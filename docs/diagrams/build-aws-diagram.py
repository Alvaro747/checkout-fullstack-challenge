"""Genera docs/diagrams/aws-architecture.svg (íconos oficiales de AWS) para el README.

Uso:
  pip install diagrams          # trae el paquete de íconos oficiales de AWS
  python -c "import diagrams,os;print(os.path.join(os.path.dirname(diagrams.__file__),'..','resources','aws'))" > root.txt
  python docs/diagrams/build-aws-diagram.py root.txt aws-architecture.svg
Luego se exporta a PNG con cualquier navegador (se usó Chrome a 2x).
"""
import base64
import sys

ROOT = open(sys.argv[1]).read().strip()
OUT = sys.argv[2]

ICONS = {
    'users': 'general/users.png',
    'internet': 'general/internet-alt1.png',
    'aws': 'aws.png',
    'cloudfront': 'network/cloudfront.png',
    's3': 'storage/simple-storage-service-s3.png',
    'igw': 'network/internet-gateway.png',
    'ec2': 'compute/ec2.png',
    'rds': 'database/rds-postgresql-instance.png',
    'secrets': 'security/secrets-manager.png',
    'ecr': 'compute/ec2-container-registry.png',
    'logs': 'management/cloudwatch-logs.png',
    'ssm': 'management/systems-manager.png',
    'iam': 'security/identity-and-access-management-iam-role.png',
    'cfn': 'management/cloudformation.png',
    'lambda': 'compute/lambda.png',
}


def data(name):
    raw = open(f'{ROOT}/{ICONS[name]}', 'rb').read()
    return 'data:image/png;base64,' + base64.b64encode(raw).decode()


W, H = 1600, 1150
INK = '#232F3E'
parts = []


def add(s):
    parts.append(s)


def icon(name, x, y, size=56):
    add(f'<image href="{data(name)}" x="{x}" y="{y}" width="{size}" height="{size}"/>')


def text(x, y, lines, size=15, weight=400, anchor='middle', color=INK, gap=None):
    gap = gap or size + 4
    for i, line in enumerate(lines):
        w = 700 if (weight == 'first' and i == 0) else (400 if weight == 'first' else weight)
        add(
            f'<text x="{x}" y="{y + i * gap}" font-size="{size}" font-weight="{w}" '
            f'text-anchor="{anchor}" fill="{color}">{line}</text>'
        )


def box(x, y, w, h, stroke, fill='none', dash=None, title=None, title_color=None, badge=None, radius=4):
    d = f' stroke-dasharray="{dash}"' if dash else ''
    add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}" stroke="{stroke}" stroke-width="2"{d}/>')
    if title:
        tx = x + 12
        if badge:
            add(f'<rect x="{x}" y="{y}" width="34" height="34" fill="{stroke}"/>')
            add(f'<text x="{x + 17}" y="{y + 23}" font-size="17" text-anchor="middle" fill="#fff">{badge}</text>')
            tx = x + 44
        add(f'<text x="{tx}" y="{y + 23}" font-size="16" font-weight="700" fill="{title_color or stroke}">{title}</text>')


def arrow(path, color=INK, dash=None, width=2.2):
    d = f' stroke-dasharray="{dash}"' if dash else ''
    marker = 'url(#head)' if color == INK else 'url(#head-accent)'
    add(f'<path d="{path}" fill="none" stroke="{color}" stroke-width="{width}"{d} marker-end="{marker}"/>')


def label(x, y, content, anchor='middle', color=INK):
    # Fondo blanco para que el texto se lea sobre las líneas.
    w = len(content) * 7.6 + 14
    lx = x - w / 2 if anchor == 'middle' else x - 7
    add(f'<rect x="{lx}" y="{y - 15}" width="{w}" height="21" rx="4" fill="#fff" opacity=".95"/>')
    add(f'<text x="{x}" y="{y}" font-size="14" font-weight="600" text-anchor="{anchor}" fill="{color}">{content}</text>')


ACCENT = '#D13212'

# ───── Fuera de AWS ─────
icon('users', 198, 28, 64)
text(230, 112, ['Clientes'], 15, 700)
box(1300, 22, 250, 100, '#7D8998', '#F8F8F8', radius=8)
icon('internet', 1312, 40, 56)
text(1376, 60, ['Pasarela de pagos', '(sandbox, externa)', 'tokeniza y cobra'], 14, 'first', 'start')

# ───── AWS Cloud ─────
box(30, 150, 1540, 940, INK)
add(f'<rect x="30" y="150" width="44" height="38" fill="{INK}"/>')
add(f'<image href="{data("aws")}" x="35" y="154" width="34" height="30"/>')
add(f'<text x="84" y="175" font-size="17" font-weight="700" fill="{INK}">AWS Cloud</text>')

# CloudFront (global)
box(60, 200, 600, 115, '#8C4FFF', '#FAF7FF', dash='6 4', title='Borde global de CloudFront', radius=6)
icon('cloudfront', 202, 238, 56)
text(282, 252, ['Distribución CloudFront · HTTPS · HTTP/3',
                'CloudFront Function: rutas de la SPA → index.html',
                'Headers: HSTS · CSP · X-Frame-Options · nosniff'], 14, 'first', 'start')

# ───── Región ─────
box(60, 345, 1480, 725, '#147EBA', dash='8 5', title='Región us-east-2 (Ohio)', badge='⚑')

# S3
icon('s3', 202, 470, 56)
text(230, 545, ['Amazon S3', 'bucket privado', 'SPA compilada', 'acceso solo por OAC'], 14, 'first')

# VPC
box(300, 400, 840, 650, '#8C4FFF', title='VPC 10.0.0.0/16 · sin NAT Gateway', badge='☁')
icon('igw', 691, 377, 48)
text(760, 393, ['Internet Gateway'], 13, 600, 'start', '#8C4FFF')

# Zonas de disponibilidad
for (x, name) in ((322, 'Zona de disponibilidad us-east-2a'), (727, 'Zona de disponibilidad us-east-2b')):
    box(x, 445, 395, 590, '#147EBA', dash='6 4', radius=2)
    text(x + 197, 468, [name], 14, 700, color='#147EBA')

# Subredes
GREEN, TEAL = '#7AA116', '#00A4A6'
box(340, 485, 360, 235, GREEN, '#F2F8E8', title='Subred pública 10.0.0.0/24', badge='🔓')
icon('ec2', 489, 545, 56)
text(517, 622, ['EC2 t4g.micro (ARM)', 'Docker · API NestJS', 'Security group: puerto 80', 'solo desde CloudFront · sin SSH'], 14, 'first')

box(340, 745, 360, 275, TEAL, '#EAF7F7', title='Subred aislada 10.0.2.0/24', badge='🔒')
icon('rds', 489, 820, 56)
text(517, 897, ['RDS PostgreSQL 16', 'db.t4g.micro · cifrada', 'sin acceso público', 'sin ruta a internet'], 14, 'first')

box(745, 485, 360, 235, GREEN, '#F2F8E8', title='Subred pública 10.0.1.0/24', badge='🔓')
text(925, 525, ['Sin instancias:', 'lista para una segunda EC2'], 14, 'first', color='#5A6B7B')

box(745, 745, 360, 275, TEAL, '#EAF7F7', title='Subred aislada 10.0.3.0/24', badge='🔒')
text(925, 830, ['Sin instancias: RDS exige', 'subredes en 2 zonas.', 'Base Single-AZ (sin réplica)', 'para cuidar el costo.'], 14, 'first', color='#5A6B7B')

# Servicios regionales
add(f'<text x="1170" y="430" font-size="15" font-weight="700" fill="{INK}">Servicios que usa la EC2 (rol IAM)</text>')
services = [
    ('secrets', 'Secrets Manager', 'credenciales de la base y llaves', 'de la pasarela · al arrancar'),
    ('ecr', 'Amazon ECR', 'imagen Docker de la API', 'al arrancar (y al desplegar)'),
    ('logs', 'CloudWatch Logs', 'logs JSON con requestId', 'cada petición · 7 días'),
    ('ssm', 'Systems Manager', 'Session Manager en vez de SSH', 'solo en mantenimiento'),
    ('iam', 'IAM', 'rol con permisos mínimos', 'de la EC2'),
]
for i, (name, title, l1, l2) in enumerate(services):
    y = 450 + i * 82
    icon(name, 1176, y, 48)
    text(1236, y + 16, [title, l1, l2], 14, 'first', 'start', gap=17)

box(1165, 868, 360, 182, '#E7157B', '#FDF2F8', dash='6 4', title='Solo al desplegar (AWS CDK)', radius=6)
icon('cfn', 1180, 905, 44)
text(1234, 921, ['CloudFormation', 'crea y actualiza toda la stack'], 14, 'first', 'start', gap=17)
icon('lambda', 1180, 973, 44)
text(1234, 989, ['Lambda de CDK', 'sube la SPA a S3 e invalida', 'la caché de CloudFront'], 14, 'first', 'start', gap=17)

# ───── Flechas ─────
arrow('M230 120 V 234')
label(230, 140, '① HTTPS')
arrow('M218 298 V 466')
label(190, 420, '② la SPA')
arrow('M244 298 V 330 H 715 V 373')
label(480, 335, '③ /api/* → puerto 80 de la EC2')
arrow('M715 427 V 515 H 517 V 541')
arrow('M517 692 V 816')
label(517, 735, '④ SQL por TLS verificado')
arrow('M739 401 H 1425 V 126')
label(1060, 393, '⑤ cobro firmado y consultas (llave privada)')
arrow('M266 60 H 1296', ACCENT, '7 5')
label(780, 55, 'la tarjeta se tokeniza directo en la pasarela: nunca pasa por AWS', color=ACCENT)
arrow('M546 600 H 1140 V 474 H 1172', dash='7 5')
label(925, 594, 'rol IAM: secretos, imagen, logs')

# Títulos por encima de las flechas, con fondo para que se lean.
add('<rect x="70" y="206" width="295" height="24" fill="#FAF7FF"/>')
add('<text x="72" y="223" font-size="16" font-weight="700" fill="#8C4FFF">Borde global de CloudFront</text>')
add('<rect x="98" y="353" width="190" height="24" fill="#fff"/>')
add('<text x="104" y="368" font-size="16" font-weight="700" fill="#147EBA">Región us-east-2 (Ohio)</text>')

# Leyenda
add(f'<line x1="60" y1="1118" x2="110" y2="1118" stroke="{INK}" stroke-width="2.2"/>')
text(120, 1123, ['Flujo de una compra (① a ⑤)'], 14, 400, 'start')
add(f'<line x1="380" y1="1118" x2="430" y2="1118" stroke="{INK}" stroke-width="2.2" stroke-dasharray="7 5"/>')
text(440, 1123, ['La EC2 hacia los servicios de AWS'], 14, 400, 'start')
add(f'<line x1="740" y1="1118" x2="790" y2="1118" stroke="{ACCENT}" stroke-width="2.2" stroke-dasharray="7 5"/>')
text(800, 1123, ['Navegador → pasarela'], 14, 400, 'start')
text(1540, 1123, ['Una sola stack de CDK · ~US$25/mes'], 14, 700, 'end')

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}"
  font-family="Helvetica Neue, Arial, sans-serif">
  <defs>
    <marker id="head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="{INK}"/></marker>
    <marker id="head-accent" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="{ACCENT}"/></marker>
  </defs>
  <rect width="{W}" height="{H}" fill="#fff"/>
  {chr(10).join(parts)}
</svg>'''
open(OUT, 'w').write(svg)
print('ok', len(svg) // 1024, 'KB')
