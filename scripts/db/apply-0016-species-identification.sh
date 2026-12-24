#!/usr/bin/env bash
# Applies drizzle migration 0016 (assistant quota slots + species identification
# feedback) to the self-hosted MySQL database, idempotently and additively.
#
# Why this exists: production was historically kept in sync with `drizzle-kit push`,
# so `__drizzle_migrations` does not match the SQL files and the deploy workflow
# never runs migrations. This script adds only the objects that are missing, keeps
# every existing column and row, and records 0016 in the journal so a later
# `drizzle-kit migrate` does not try to run it a second time.
#
# Run on the VM as root:  bash apply-0016-species-identification.sh
set -euo pipefail

DB_CONTAINER=${DB_CONTAINER:-ionos-db-1}
DB_NAME=${DB_NAME:-blackwaterleaf}
CNF=/run/bwl-mig-0016.cnf
MIGRATION_0016_SHA=2174a1f0163b8c8d537d18d415f159be79f7a77fc1aa2aa874671356ddb72c89
MIGRATION_0016_WHEN=1793521040649

cleanup() { docker exec "$DB_CONTAINER" rm -f "$CNF" >/dev/null 2>&1 || true; }
trap cleanup EXIT

# Root password stays inside the container; it is never passed as an argument.
docker exec -i "$DB_CONTAINER" sh -c "umask 077; cat > $CNF" <<EOF
[client]
user=root
password="${MYSQL_ROOT_PASSWORD:?MYSQL_ROOT_PASSWORD must be exported in this shell}"
EOF

q() { docker exec "$DB_CONTAINER" mysql --defaults-extra-file="$CNF" -N -B "$DB_NAME" -e "$1" 2>/dev/null; }
one() { q "$1" | head -n 1; }

has_column() {
  [ "$(one "SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='$DB_NAME' AND TABLE_NAME='$1' AND COLUMN_NAME='$2'")" != "0" ]
}
has_index() {
  [ "$(one "SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA='$DB_NAME' AND TABLE_NAME='$1' AND INDEX_NAME='$2'")" != "0" ]
}
has_table() {
  [ "$(one "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='$DB_NAME' AND TABLE_NAME='$1'")" != "0" ]
}
has_fk() {
  [ "$(one "SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA='$DB_NAME' AND TABLE_NAME='$1' AND CONSTRAINT_NAME='$2'")" != "0" ]
}
step() { echo "[migration-0016] $1"; }

step "preconditions"
for t in users assistant_usage __drizzle_migrations; do
  if ! has_table "$t"; then echo "missing prerequisite table: $t" >&2; exit 1; fi
done

step "adding assistant_usage columns where missing"
has_column assistant_usage operation || q "ALTER TABLE \`assistant_usage\` ADD \`operation\` enum('chat','plant_identify','species_identify','aquarium_analyze') NOT NULL DEFAULT 'chat'"
has_column assistant_usage requestStatus || q "ALTER TABLE \`assistant_usage\` ADD \`requestStatus\` enum('reserved','completed','failed') NOT NULL DEFAULT 'failed'"
has_column assistant_usage quotaDay || q "ALTER TABLE \`assistant_usage\` ADD \`quotaDay\` varchar(10)"
has_column assistant_usage quotaSlot || q "ALTER TABLE \`assistant_usage\` ADD \`quotaSlot\` int"

step "classifying historical rows (no row is deleted or changed otherwise)"
q "UPDATE \`assistant_usage\` SET \`requestStatus\` = CASE WHEN \`completionChars\` > 0 THEN 'completed' ELSE 'failed' END, \`quotaDay\` = DATE_FORMAT(\`createdAt\`, '%Y-%m-%d') WHERE \`quotaDay\` IS NULL"

q "ALTER TABLE \`assistant_usage\` MODIFY COLUMN \`requestStatus\` enum('reserved','completed','failed') NOT NULL DEFAULT 'reserved'"

step "adding assistant_usage indexes where missing"
has_index assistant_usage assistant_usage_user_day_slot_unique || q "CREATE UNIQUE INDEX \`assistant_usage_user_day_slot_unique\` ON \`assistant_usage\` (\`userId\`,\`quotaDay\`,\`quotaSlot\`)"
has_index assistant_usage assistant_usage_user_day_status_idx || q "CREATE INDEX \`assistant_usage_user_day_status_idx\` ON \`assistant_usage\` (\`userId\`,\`quotaDay\`,\`requestStatus\`)"

if ! has_table species_identification_feedback; then
  step "creating species_identification_feedback"
  q "CREATE TABLE \`species_identification_feedback\` (
    \`id\` int AUTO_INCREMENT NOT NULL,
    \`usageId\` int NOT NULL,
    \`userId\` int NOT NULL,
    \`satisfied\` boolean,
    \`note\` text,
    \`createdAt\` timestamp NOT NULL DEFAULT (now()),
    \`updatedAt\` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT \`species_identification_feedback_id\` PRIMARY KEY(\`id\`),
    CONSTRAINT \`species_ident_feedback_usage_user_unique\` UNIQUE(\`usageId\`,\`userId\`)
  )"
else
  step "species_identification_feedback already present"
fi
has_fk species_identification_feedback species_ident_feedback_usageId_assistant_usage_id_fk || q "ALTER TABLE \`species_identification_feedback\` ADD CONSTRAINT \`species_ident_feedback_usageId_assistant_usage_id_fk\` FOREIGN KEY (\`usageId\`) REFERENCES \`assistant_usage\`(\`id\`) ON DELETE no action ON UPDATE no action"
has_fk species_identification_feedback species_ident_feedback_userId_users_id_fk || q "ALTER TABLE \`species_identification_feedback\` ADD CONSTRAINT \`species_ident_feedback_userId_users_id_fk\` FOREIGN KEY (\`userId\`) REFERENCES \`users\`(\`id\`) ON DELETE no action ON UPDATE no action"
has_index species_identification_feedback species_ident_feedback_user_satisfied_idx || q "CREATE INDEX \`species_ident_feedback_user_satisfied_idx\` ON \`species_identification_feedback\` (\`userId\`,\`satisfied\`,\`updatedAt\`)"

if [ "$(one "SELECT COUNT(*) FROM \`__drizzle_migrations\` WHERE created_at = $MIGRATION_0016_WHEN")" = "0" ]; then
  step "recording migration 0016 in drizzle journal"
  q "INSERT INTO \`__drizzle_migrations\` (\`hash\`, \`created_at\`) VALUES ('$MIGRATION_0016_SHA', $MIGRATION_0016_WHEN)"
fi

step "verification"
for c in operation requestStatus quotaDay quotaSlot; do
  printf '  column assistant_usage.%s: %s\n' "$c" "$(has_column assistant_usage "$c" && echo present || echo MISSING)"
done
printf '  table species_identification_feedback: %s\n' "$(has_table species_identification_feedback && echo present || echo MISSING)"
printf '  rows assistant_usage total/completed/failed/reserved: %s\n' "$(q "SELECT CONCAT_WS('/', COUNT(*), SUM(requestStatus='completed'), SUM(requestStatus='failed'), SUM(requestStatus='reserved')) FROM \`assistant_usage\`")"
printf '  rows today (UTC): %s\n' "$(q "SELECT CONCAT_WS('/', COUNT(*), SUM(requestStatus='completed'), COALESCE(MAX(quotaSlot),0)) FROM \`assistant_usage\` WHERE quotaDay = DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d')")"
step "done"
