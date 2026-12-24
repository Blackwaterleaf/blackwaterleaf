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

echo; echo "=== SCHEMA DRIFT: expected (drizzle snapshot 0016) vs production ==="
docker exec "$DB" sh -c 'mysql -ublackwaterleaf -p"$MYSQL_PASSWORD" blackwaterleaf -N -B -e "SELECT LOWER(TABLE_NAME), LOWER(COLUMN_NAME) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY 1,2"' 2>/dev/null | tr '\t' '\t' > /tmp/actual.tsv
cat > /tmp/expected.tsv <<'EXPECTED'
assistant_usage	clientRequestId
assistant_usage	completionChars
assistant_usage	createdAt
assistant_usage	id
assistant_usage	model
assistant_usage	operation
assistant_usage	promptChars
assistant_usage	quotaDay
assistant_usage	quotaSlot
assistant_usage	realm
assistant_usage	requestStatus
assistant_usage	userId
audit_ledger_entries	action
audit_ledger_entries	actorId
audit_ledger_entries	createdAt
audit_ledger_entries	entryHash
audit_ledger_entries	eventId
audit_ledger_entries	id
audit_ledger_entries	payloadHash
audit_ledger_entries	previousHash
audit_ledger_entries	signature
audit_ledger_entries	targetId
audit_ledger_entries	targetType
audit_ledger_heads	id
audit_ledger_heads	lastEntryHash
audit_ledger_heads	updatedAt
community_posts	commentsCount
community_posts	content
community_posts	createdAt
community_posts	id
community_posts	likesCount
community_posts	realm
community_posts	status
community_posts	updatedAt
community_posts	userId
community_posts	visibility
knowledge_articles	content
knowledge_articles	createdAt
knowledge_articles	evidenceState
knowledge_articles	excerpt
knowledge_articles	id
knowledge_articles	isPublished
knowledge_articles	locale
knowledge_articles	publishedAt
knowledge_articles	realm
knowledge_articles	slug
knowledge_articles	sources
knowledge_articles	title
knowledge_articles	updatedAt
local_auth_tokens	createdAt
local_auth_tokens	expiresAt
local_auth_tokens	id
local_auth_tokens	purpose
local_auth_tokens	tokenHash
local_auth_tokens	usedAt
local_auth_tokens	userId
local_credentials	createdAt
local_credentials	email
local_credentials	emailVerifiedAt
local_credentials	id
local_credentials	lastSignedInAt
local_credentials	normalizedEmail
local_credentials	passwordChangedAt
local_credentials	passwordHash
local_credentials	updatedAt
local_credentials	userId
media_assets	accessUrl
media_assets	byteSize
media_assets	createdAt
media_assets	height
media_assets	id
media_assets	kind
media_assets	mimeType
media_assets	observationId
media_assets	postId
media_assets	storageKey
media_assets	userId
media_assets	visibility
media_assets	width
moderation_logs	action
moderation_logs	actorId
moderation_logs	createdAt
moderation_logs	id
moderation_logs	note
moderation_logs	targetId
moderation_logs	targetType
observations	clientId
observations	createdAt
observations	evidenceState
observations	id
observations	metrics
observations	note
observations	realm
observations	revision
observations	scientificName
observations	subject
observations	syncState
observations	updatedAt
observations	userId
observations	visibility
partner_authorizations	authorizationVersion
partner_authorizations	confirmedByUserId
partner_authorizations	createdAt
partner_authorizations	eventId
partner_authorizations	id
partner_authorizations	partnerId
partner_authorizations	state
partner_placements	createdAt
partner_placements	createdByUserId
partner_placements	endsAt
partner_placements	id
partner_placements	partnerId
partner_placements	placement
partner_placements	startsAt
partner_placements	status
partner_placements	updatedAt
partner_product_images	altText
partner_product_images	byteSize
partner_product_images	createdAt
partner_product_images	id
partner_product_images	mimeType
partner_product_images	position
partner_product_images	productId
partner_product_images	sourceUrl
partner_product_images	storageKey
partner_product_images	updatedAt
partner_products	createdAt
partner_products	createdByUserId
partner_products	description
partner_products	destinationUrl
partner_products	id
partner_products	imageAltText
partner_products	imageByteSize
partner_products	imageMimeType
partner_products	imageStorageKey
partner_products	marketplaceCategory
partner_products	partnerId
partner_products	priceLabel
partner_products	productType
partner_products	seoDescription
partner_products	seoTitle
partner_products	sourceDescriptionHtml
partner_products	sourceHandle
partner_products	sourceImageUrl
partner_products	sourceProductCategory
partner_products	sourceTags
partner_products	sourceVariants
partner_products	sourceVendor
partner_products	status
partner_products	title
partner_products	updatedAt
partner_products	variantCount
partner_products	variantSummary
partner_profiles	authorizationConfirmedAt
partner_profiles	createdAt
partner_profiles	createdByUserId
partner_profiles	destinationUrl
partner_profiles	disclosureLabel
partner_profiles	displayName
partner_profiles	id
partner_profiles	partyType
partner_profiles	status
partner_profiles	updatedAt
post_comments	content
post_comments	createdAt
post_comments	id
post_comments	parentId
post_comments	postId
post_comments	status
post_comments	updatedAt
post_comments	userId
post_likes	createdAt
post_likes	id
post_likes	postId
post_likes	userId
private_habitats	createdAt
private_habitats	details
private_habitats	id
private_habitats	kind
private_habitats	name
private_habitats	updatedAt
private_habitats	userId
smart_device_connections	createdAt
smart_device_connections	habitatId
smart_device_connections	id
smart_device_connections	modelLabel
smart_device_connections	provider
smart_device_connections	requestedMetrics
smart_device_connections	status
smart_device_connections	updatedAt
smart_device_connections	userId
smart_device_measurements	createdAt
smart_device_measurements	deviceConnectionId
smart_device_measurements	habitatId
smart_device_measurements	id
smart_device_measurements	metric
smart_device_measurements	observedAt
smart_device_measurements	quality
smart_device_measurements	receivedAt
smart_device_measurements	source
smart_device_measurements	unit
smart_device_measurements	userId
smart_device_measurements	valueDecimal
species_identification_feedback	createdAt
species_identification_feedback	id
species_identification_feedback	note
species_identification_feedback	satisfied
species_identification_feedback	updatedAt
species_identification_feedback	usageId
species_identification_feedback	userId
user_consent_current	createdAt
user_consent_current	granted
user_consent_current	grantedAt
user_consent_current	id
user_consent_current	policyVersion
user_consent_current	purpose
user_consent_current	revokedAt
user_consent_current	updatedAt
user_consent_current	userId
user_consent_events	eventType
user_consent_events	granted
user_consent_events	id
user_consent_events	occurredAt
user_consent_events	policyVersion
user_consent_events	purpose
user_consent_events	userId
user_consents	createdAt
user_consents	granted
user_consents	grantedAt
user_consents	id
user_consents	policyVersion
user_consents	purpose
user_consents	revokedAt
user_consents	updatedAt
user_consents	userId
users	avatarStorageKey
users	avatarUrl
users	bio
users	createdAt
users	email
users	id
users	lastSignedIn
users	locale
users	location
users	loginMethod
users	name
users	openId
users	profileVisibility
users	role
users	socialFacebook
users	socialInstagram
users	socialTiktok
users	socialWebsite
users	socialYoutube
users	status
users	unitSystem
users	updatedAt
users	username
xp_events	createdAt
xp_events	dayKey
xp_events	eventKey
xp_events	eventType
xp_events	id
xp_events	points
xp_events	policyVersion
xp_events	sourceId
xp_events	sourceType
xp_events	userId
EXPECTED
echo "actual table.column rows: $(wc -l < /tmp/actual.tsv)  expected: $(wc -l < /tmp/expected.tsv)"
echo "--- MISSING TABLES (in schema, not in DB):"
awk -F'\t' '{print $1}' /tmp/expected.tsv | sort -u > /tmp/exp_tables
awk -F'\t' '{print $1}' /tmp/actual.tsv | sort -u > /tmp/act_tables
comm -23 /tmp/exp_tables /tmp/act_tables
echo "--- EXTRA TABLES (in DB, not in schema):"
comm -13 /tmp/exp_tables /tmp/act_tables
echo "--- MISSING COLUMNS (in schema, not in DB):"
tr '\t' '|' < /tmp/expected.tsv | tr 'A-Z' 'a-z' | sort -u > /tmp/exp_all
tr '\t' '|' < /tmp/actual.tsv | tr 'A-Z' 'a-z' | sort -u > /tmp/act_all
comm -23 /tmp/exp_all /tmp/act_all
echo "--- EXTRA COLUMNS (in DB, not in schema):"
comm -13 /tmp/exp_all /tmp/act_all

echo; echo "=== DRIZZLE MIGRATIONS TABLE ==="
docker exec "$DB" sh -c 'mysql -ublackwaterleaf -p"$MYSQL_PASSWORD" blackwaterleaf -N -e "SELECT COUNT(*), FROM_UNIXTIME(MAX(created_at)/1000) FROM __drizzle_migrations"' 2>&1 | head -3
