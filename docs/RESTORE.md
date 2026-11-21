# Database backup and restore

The nightly GitHub Actions job uploads a PostgreSQL custom-format dump to
`BACKUP_S3_URI`. Configure these repository secrets before enabling the job:

- `DATABASE_URL`
- `BACKUP_S3_URI` (for example `s3://my-bucket/inema-bakery`)
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_DEFAULT_REGION`

To restore a dump into an empty or disposable database, download it and run:

```sh
aws s3 cp s3://my-bucket/inema-bakery/inema-bakery-YYYYMMDDTHHMMSSZ.dump /tmp/inema.dump
createdb --maintenance-db=postgres restored_inema_bakery
pg_restore --clean --if-exists --no-owner --dbname="$RESTORE_DATABASE_URL" /tmp/inema.dump
```

Set `RESTORE_DATABASE_URL` to the target database connection string. Never
restore over production without first taking a fresh backup and confirming the
target URL.
