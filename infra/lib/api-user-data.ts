export interface ApiUserDataProps {
  region: string;
  /** Imagen de la API en ECR (la construye y sube CDK en cada deploy). */
  imageUri: string;
  /** ARN del secreto que crea RDS (usuario, contraseña, host, puerto y base). */
  databaseSecretArn: string;
  /** ARN del secreto con la URL y las llaves de la pasarela (se cargan fuera de CDK). */
  paymentSecretArn: string;
  logGroupName: string;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
}

/** Ruta del bundle de certificados de RDS dentro de la imagen (ver backend/Dockerfile). */
const RDS_CA = '/app/certs/rds-global-bundle.pem';

/**
 * Script de arranque de la EC2. Instala Docker y deja un servicio systemd que, en cada arranque
 * del contenedor, lee los secretos de Secrets Manager (nunca quedan en el código ni en la plantilla),
 * arma las variables de entorno y levanta la API en el puerto 80.
 * Si un secreto aún no tiene valor, el servicio reintenta cada 15 s hasta que esté.
 */
export function apiUserData(props: ApiUserDataProps): string[] {
  const registry = props.imageUri.split('/')[0];

  const startScript = [
    '#!/bin/bash',
    'set -euo pipefail',
    `REGION="${props.region}"`,
    'secret() { aws secretsmanager get-secret-value --region "$REGION" --secret-id "$1" --query SecretString --output text; }',
    `db=$(secret "${props.databaseSecretArn}")`,
    `pay=$(secret "${props.paymentSecretArn}")`,
    // Cada valor se lee en una variable ANTES de escribir el archivo: si un secreto aún no tiene
    // el formato esperado, set -e detiene el script con un mensaje claro y systemd reintenta.
    // (Un error dentro de una sustitución en un heredoc no detendría el script.)
    'if ! jq -e "has(\\"PAYMENT_API_URL\\")" <<<"$pay" >/dev/null 2>&1; then',
    `  echo "El secreto de la pasarela aún no está cargado (${props.paymentSecretArn}); reintento en 15 s" >&2`,
    '  exit 1',
    'fi',
    'user=$(jq -er .username <<<"$db"); pass=$(jq -er ".password|@uri" <<<"$db")',
    'host=$(jq -er .host <<<"$db"); port=$(jq -er .port <<<"$db"); name=$(jq -er .dbname <<<"$db")',
    'base="postgresql://$user:$pass@$host:$port/$name?schema=public"',
    'api_url=$(jq -er .PAYMENT_API_URL <<<"$pay"); public_key=$(jq -er .PAYMENT_PUBLIC_KEY <<<"$pay")',
    'private_key=$(jq -er .PAYMENT_PRIVATE_KEY <<<"$pay"); integrity_key=$(jq -er .PAYMENT_INTEGRITY_KEY <<<"$pay")',
    'umask 077',
    'cat > /opt/checkout/app.env <<ENV',
    'PORT=3000',
    'TRUST_PROXY_HOPS=1',
    `DATABASE_URL=$base&sslmode=verify-full&sslrootcert=${RDS_CA}`,
    `MIGRATE_DATABASE_URL=$base&sslmode=require&sslcert=${RDS_CA}`,
    'PAYMENT_API_URL=$api_url',
    'PAYMENT_PUBLIC_KEY=$public_key',
    'PAYMENT_PRIVATE_KEY=$private_key',
    'PAYMENT_INTEGRITY_KEY=$integrity_key',
    `BASE_FEE_IN_CENTS=${props.baseFeeInCents}`,
    `DELIVERY_FEE_IN_CENTS=${props.deliveryFeeInCents}`,
    'ENV',
    `aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "${registry}"`,
    `docker pull "${props.imageUri}"`,
    'docker rm -f checkout-api >/dev/null 2>&1 || true',
    'exec docker run --name checkout-api --env-file /opt/checkout/app.env -p 80:3000 \\',
    `  --log-driver awslogs --log-opt awslogs-region="$REGION" --log-opt awslogs-group="${props.logGroupName}" \\`,
    `  "${props.imageUri}"`,
  ].join('\n');

  const service = [
    '[Unit]',
    'Description=Checkout API',
    'After=docker.service network-online.target',
    'Requires=docker.service',
    '',
    '[Service]',
    'ExecStart=/opt/checkout/start.sh',
    'ExecStop=/usr/bin/docker stop checkout-api',
    'Restart=always',
    'RestartSec=15',
    '',
    '[Install]',
    'WantedBy=multi-user.target',
  ].join('\n');

  return [
    'set -euxo pipefail',
    'dnf install -y docker jq',
    'systemctl enable --now docker',
    'install -d -m 700 /opt/checkout',
    "cat > /opt/checkout/start.sh <<'SCRIPT'",
    startScript,
    'SCRIPT',
    'chmod 700 /opt/checkout/start.sh',
    "cat > /etc/systemd/system/checkout-api.service <<'UNIT'",
    service,
    'UNIT',
    'systemctl daemon-reload',
    'systemctl enable --now checkout-api',
  ];
}
