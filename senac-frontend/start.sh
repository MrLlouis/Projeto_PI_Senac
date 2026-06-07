#!/bin/bash
# ────────────────────────────────────────────────────────────────
# Senac — Inicia API + Frontend
# ────────────────────────────────────────────────────────────────
set -e

API_DIR="$(cd "$(dirname "$0")/../senac-api" 2>/dev/null && pwd || echo "")"
FRONT_DIR="$(cd "$(dirname "$0")" && pwd)"

# Verifica se a API existe ao lado
if [ -z "$API_DIR" ] || [ ! -f "$API_DIR/package.json" ]; then
  echo "❌  Pasta senac-api não encontrada ao lado de senac-frontend/"
  echo "    Estrutura esperada:"
  echo "    projeto/"
  echo "    ├── senac-api/"
  echo "    └── senac-frontend/"
  exit 1
fi

# Instala dependências da API se necessário
if [ ! -d "$API_DIR/node_modules" ]; then
  echo "📦  Instalando dependências da API..."
  (cd "$API_DIR" && npm install)
fi

# Copia o .env se não existir
if [ ! -f "$API_DIR/.env" ]; then
  cp "$API_DIR/.env.example" "$API_DIR/.env"
  echo "⚠️   Arquivo .env criado a partir do exemplo."
  echo "    Edite $API_DIR/.env com suas credenciais antes de continuar."
  exit 1
fi

echo ""
echo "🚀  Iniciando a API Senac..."
echo "    Frontend: abra $FRONT_DIR/index.html no browser"
echo "    API:      http://localhost:3000"
echo ""

(cd "$API_DIR" && npm run dev)
