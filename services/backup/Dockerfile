FROM postgres:17-alpine
RUN apk add --no-cache aws-cli
COPY backup.sh /backup.sh
RUN chmod 755 /backup.sh
CMD ["/backup.sh"]
