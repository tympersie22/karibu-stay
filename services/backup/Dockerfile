FROM postgres:18-alpine
RUN apk add --no-cache aws-cli su-exec
COPY backup.sh /backup.sh
RUN chmod 755 /backup.sh
CMD ["/backup.sh"]
