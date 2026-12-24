#!/usr/bin/env bash
# Read-only diagnostics for profile.closeAccount failures. Changes nothing.
set +e

echo "=== CONTAINERS ==="
docker ps --format '{{.Names}}\t{{.Image}}\t{{.Status}}' | grep -i -E 'ionos|blackwaterleaf|app|db' | head

APP=$(docker ps --format '{{.Names}}' | grep -E 'ionos-app-1$' | head -1)
DB=$(docker ps --format '{{.Names}}' | grep -E 'ionos-db-1$' | head -1)
echo "APP=$APP DB=$DB"

echo; echo "=== APP LOG: closeAccount failure ==="
docker logs --tail 600 "$APP" 2>&1 | grep -n -A25 "species_identification_feedback" | tail -60

echo; echo "=== TABLE DEFINITION: species_identification_feedback ==="
docker exec "$DB" sh -c 'mysql -ublackwaterleaf -p"$MYSQL_PASSWORD" blackwaterleaf -N -e "SHOW CREATE TABLE species_identification_feedback"' 2>&1 | sed -E 's/(PASSWORD|password)[^ ]*/\1 <redacted>/Ig' | head -60

echo; echo "=== FOREIGN KEYS REFERENCING species_identification_feedback ==="
docker exec "$DB" sh -c 'mysql -ublackwaterleaf -p"$MYSQL_PASSWORD" blackwaterleaf -e "SELECT TABLE_NAME, COLUMN_NAME, CONSTRAINT_NAME, REFERENCED_TABLE_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME=\"species_identification_feedback\""' 2>&1 | head -20

echo; echo "=== ALL FOREIGN KEYS (name -> table.column) ==="
docker exec "$DB" sh -c 'mysql -ublackwaterleaf -p"$MYSQL_PASSWORD" blackwaterleaf -N -e "SELECT CONSTRAINT_NAME, TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY REFERENCED_TABLE_NAME, TABLE_NAME"' 2>&1 | head -150

echo; echo "=== ON DELETE RULES ==="
docker exec "$DB" sh -c 'mysql -ublackwaterleaf -p"$MYSQL_PASSWORD" blackwaterleaf -N -e "SELECT rc.CONSTRAINT_NAME, rc.TABLE_NAME, rc.DELETE_RULE, rc.REFERENCED_TABLE_NAME FROM information_schema.REFERENTIAL_CONSTRAINTS rc WHERE rc.CONSTRAINT_SCHEMA=DATABASE() ORDER BY rc.REFERENCED_TABLE_NAME"' 2>&1 | head -150
