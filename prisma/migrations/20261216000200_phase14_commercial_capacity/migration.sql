BEGIN;

-- Preservar capacidades individuales antes de
-- actualizar la definición global de Empresarial.

ALTER TABLE "TenantSubscription"
ADD COLUMN "legacyCapacity" JSONB;

WITH latest AS (
    SELECT DISTINCT ON ("tenantId")
        id,
        "tenantId",
        "planId",
        status,
        "trialEndsAt"
    FROM "TenantSubscription"
    ORDER BY "tenantId", "startedAt" DESC, id DESC
)
UPDATE "TenantSubscription" s
SET "legacyCapacity" = jsonb_build_object(
    'users', p.limits::jsonb -> 'users',
    'warehouses', p.limits::jsonb -> 'warehouses',
    'issuePoints', p.limits::jsonb -> 'issuePoints'
)
FROM latest l
JOIN "Plan" p ON p.id = l."planId"
WHERE s.id = l.id
  AND p.key = 'enterprise'
  AND l.status = 'active'
  AND s."legacyCapacity" IS NULL;

-- Actualizar únicamente los cuatro planes conocidos.
-- No modificar IDs ni suscripciones existentes.

UPDATE "Plan"
SET
    name = CASE key
        WHEN 'free' THEN 'Básico'
        WHEN 'trial' THEN 'Negocio'
        WHEN 'pro' THEN 'Negocio'
        WHEN 'enterprise' THEN 'Empresarial'
    END,
    limits = limits::jsonb || jsonb_build_object(
        'products', 9007199254740991::bigint,
        'customers', 9007199254740991::bigint,
        'receipts', 9007199254740991::bigint,
        'openOrders', 9007199254740991::bigint,
        'activeCredits', 9007199254740991::bigint,
        'users', CASE key
            WHEN 'free' THEN 1
            WHEN 'enterprise' THEN 20
            ELSE 5
        END,
        'warehouses', CASE key
            WHEN 'free' THEN 1
            WHEN 'enterprise' THEN 20
            ELSE 3
        END,
        'issuePoints', CASE key
            WHEN 'free' THEN 1
            WHEN 'enterprise' THEN 20
            ELSE 3
        END
    ),
    features = features::jsonb || jsonb_build_object(
        'sri', true,
        'advanced_reports', key <> 'free',
        'basic_pos', true,
        'basic_products', true,
        'basic_customers', true,
        'basic_sales', true,
        'basic_credit', true
    ),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE key IN ('free', 'trial', 'pro', 'enterprise');

COMMIT;
