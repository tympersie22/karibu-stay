export function createStaffAccess({
  pool,
  tx,
  access,
  send,
  json,
  id,
  text,
  assert,
  ApiError,
  audit,
  clerk,
  loginUrl,
}) {
  const roles = [
    "manager",
    "front_desk",
    "housekeeping",
    "finance",
    "maintenance",
  ];
  const cache = new Map();
  async function claim(subject) {
    if (!clerk || (cache.get(subject) || 0) > Date.now()) return;
    const pending = await pool.query(
      "SELECT 1 FROM staff_invitations WHERE accepted_at IS NULL AND created_at > now()-interval '7 days' LIMIT 1",
    );
    if (!pending.rowCount) return;
    let user;
    try {
      user = await clerk.users.getUser(subject);
    } catch {
      throw new ApiError(503, "identity_service_unavailable");
    }
    const emails = user.emailAddresses
      .filter((v) => v.verification?.status === "verified")
      .map((v) => v.emailAddress.toLowerCase());
    if (emails.length)
      await tx(async (db) => {
        const invitations = await db.query(
          `SELECT i.*,p.organization_id FROM staff_invitations i JOIN properties p ON p.id=i.property_id
        WHERE lower(i.email)=ANY($1::text[]) AND i.accepted_at IS NULL AND i.created_at > now()-interval '7 days' FOR UPDATE OF i`,
          [emails],
        );
        for (const invite of invitations.rows) {
          const team = (
            await db.query(
              "SELECT * FROM property_team WHERE id=$1 AND property_id=$2 FOR UPDATE",
              [invite.team_member_id, invite.property_id],
            )
          ).rows[0];
          if (
            !team ||
            (team.identity_subject && team.identity_subject !== subject)
          )
            throw new ApiError(409, "staff_already_linked");
          await db.query(
            `INSERT INTO staff_memberships(organization_id,property_id,identity_subject,role) VALUES($1,$2,$3,$4)
          ON CONFLICT DO NOTHING`,
            [
              invite.organization_id,
              invite.property_id,
              subject,
              invite.access_role,
            ],
          );
          await db.query(
            "UPDATE property_team SET identity_subject=$2 WHERE id=$1",
            [team.id, subject],
          );
          await db.query(
            "UPDATE staff_invitations SET accepted_at=now() WHERE id=$1",
            [invite.id],
          );
          await audit(
            db,
            invite.property_id,
            subject,
            "staff.invitation_accepted",
            "team_member",
            team.id,
          );
        }
      });
    if (cache.size > 1000) cache.clear();
    cache.set(subject, Date.now() + 60_000);
  }
  async function handle(req, res, parts, propertyId, subject) {
    const resource = parts[3];
    if (resource === "tasks" && parts.length === 4 && req.method === "GET") {
      await access(pool, propertyId, subject, "read");
      const result = await pool.query(
        `SELECT m.*,r.number AS room_number,r.room_type,t.name AS assignee_name
        FROM maintenance_tickets m JOIN rooms r ON r.id=m.room_id JOIN property_team t ON t.id=m.assigned_to
        WHERE m.property_id=$1 AND t.identity_subject=$2
        ORDER BY (m.status='resolved'),m.due_at NULLS LAST,m.opened_at DESC`,
        [propertyId, subject],
      );
      return send(res, 200, {
        tasks: result.rows,
        open_count: result.rows.filter((v) => v.status !== "resolved").length,
      });
    }
    if (resource !== "team") return false;
    if (req.method === "GET" && parts.length === 4) {
      await access(pool, propertyId, subject, "manage");
      const result = await pool.query(
        `SELECT t.id,t.name,t.role,t.specialty,t.capacity,t.email,
        CASE WHEN t.identity_subject IS NOT NULL THEN 'active' WHEN i.id IS NOT NULL AND i.accepted_at IS NULL THEN 'invited' ELSE 'no_access' END AS access_status,
        i.access_role,COUNT(m.id) FILTER(WHERE m.status<>'resolved')::integer AS open_jobs
        FROM property_team t LEFT JOIN staff_invitations i ON i.team_member_id=t.id
        LEFT JOIN maintenance_tickets m ON m.assigned_to=t.id WHERE t.property_id=$1 GROUP BY t.id,i.id ORDER BY t.name`,
        [propertyId],
      );
      return send(res, 200, {
        team: result.rows,
        login_url: loginUrl,
        can_invite: !!clerk && !!loginUrl,
      });
    }
    if (req.method === "POST" && parts.length === 4) {
      const body = await json(req);
      const member = await tx(async (db) => {
        await access(db, propertyId, subject, "manage");
        const member = (
          await db.query(
            "INSERT INTO property_team(property_id,name,role,specialty) VALUES($1,$2,$3,$4) RETURNING id",
            [
              propertyId,
              text(body.name, 2, 100),
              text(body.role, 2, 100),
              body.specialty ? text(body.specialty, 1, 100) : "",
            ],
          )
        ).rows[0];
        await audit(
          db,
          propertyId,
          subject,
          "staff.created",
          "team_member",
          member.id,
        );
        return member;
      });
      return send(res, 201, { member });
    }
    if (req.method === "POST" && parts.length === 6 && parts[5] === "invite") {
      if (!clerk || !loginUrl)
        throw new ApiError(503, "invitations_not_configured");
      const body = await json(req),
        memberId = id(parts[4]);
      const email = text(body.email, 3, 254).toLowerCase();
      assert(
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
          !/\.(example|test|invalid)$/.test(email),
        "invalid_staff_email",
      );
      assert(roles.includes(body.access_role), "invalid_role");
      const result = await tx(async (db) => {
        const property = await access(db, propertyId, subject, "manage");
        if (property.role !== "owner" && body.access_role === "manager")
          throw new ApiError(403, "forbidden");
        const member = (
          await db.query(
            "SELECT * FROM property_team WHERE id=$1 AND property_id=$2 FOR UPDATE",
            [memberId, propertyId],
          )
        ).rows[0];
        if (!member) throw new ApiError(404, "assignee_not_found");
        if (member.identity_subject)
          throw new ApiError(409, "staff_already_linked");
        const duplicate = await db.query(
          "SELECT 1 FROM staff_invitations WHERE property_id=$1 AND lower(email)=$2 AND team_member_id<>$3",
          [propertyId, email, memberId],
        );
        if (duplicate.rowCount) throw new ApiError(409, "staff_email_in_use");
        let users;
        try {
          users = await clerk.users.getUserList({
            emailAddress: [email],
            limit: 1,
          });
        } catch {
          throw new ApiError(503, "identity_service_unavailable");
        }
        await db.query(
          `INSERT INTO staff_invitations(property_id,team_member_id,email,access_role,invited_by) VALUES($1,$2,$3,$4,$5)
          ON CONFLICT(team_member_id) DO UPDATE SET email=EXCLUDED.email,access_role=EXCLUDED.access_role,invited_by=EXCLUDED.invited_by,created_at=now()`,
          [propertyId, memberId, email, body.access_role, subject],
        );
        let emailSent = false;
        if (!users.data.length) {
          try {
            await clerk.invitations.createInvitation({
              emailAddress: email,
              redirectUrl: `${loginUrl}/?view=tasks`,
              notify: true,
              ignoreExisting: true,
              expiresInDays: 7,
            });
            emailSent = true;
          } catch {
            throw new ApiError(503, "invitation_failed");
          }
        }
        await db.query("UPDATE property_team SET email=$2 WHERE id=$1", [
          memberId,
          email,
        ]);
        if (users.data[0]) cache.delete(users.data[0].id);
        await audit(
          db,
          propertyId,
          subject,
          "staff.invited",
          "team_member",
          memberId,
        );
        return {
          email_sent: emailSent,
          existing_account: !emailSent,
          login_url: `${loginUrl}/?view=tasks`,
        };
      });
      return send(res, 201, result);
    }
    return false;
  }
  return { claim, handle };
}
