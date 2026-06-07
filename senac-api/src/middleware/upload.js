const multer = require('multer');
const path   = require('path');
const fs     = require('fs');
const { v4: uuidv4 } = require('uuid');
const { error } = require('../utils/response');

const UPLOAD_DIR   = process.env.UPLOAD_DIR || './uploads';
const MAX_SIZE_MB   = parseInt(process.env.MAX_FILE_SIZE_MB) || 10;
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_EXTS  = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];

// Garante que o diretório existe
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename:    (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  },
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_TYPES.includes(file.mimetype) && ALLOWED_EXTS.includes(ext)) {
    cb(null, true);
  } else {
    cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE',
      'Apenas PDF, JPG, PNG e WEBP são aceitos'));
  }
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_SIZE_MB * 1024 * 1024 },
});

/**
 * Middleware que trata erros de upload do Multer
 */
function handleUploadError(err, _req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return error(res, `Arquivo muito grande. Máximo ${MAX_SIZE_MB}MB`, 413);
    }
    return error(res, err.message, 400);
  }
  next(err);
}


// Aceita nomes comuns vindos do web/mobile: arquivo, certificate ou file.
const uploadCertificado = upload.fields([
  { name: 'arquivo', maxCount: 1 },
  { name: 'certificate', maxCount: 1 },
  { name: 'file', maxCount: 1 },
]);

function normalizeUploadedFile(req, _res, next) {
  if (!req.file && req.files) {
    req.file = req.files.arquivo?.[0] || req.files.certificate?.[0] || req.files.file?.[0] || null;
  }
  next();
}

module.exports = { upload, uploadCertificado, normalizeUploadedFile, handleUploadError };

