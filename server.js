const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const QRCode = require('qrcode');
const { nanoid } = require('nanoid');

const { getInvitation, saveInvitation, deleteInvitation } = require('./src/db');
const templates = require('./src/templates');

const app = express();
const PORT = process.env.PORT || 3000;
// When STORAGE_DIR is set (e.g. a mounted persistent disk in production), uploads
// live there so they survive redeploys. Locally it defaults to public/uploads,
// matching where existing uploaded photos already are.
const STORAGE_DIR = process.env.STORAGE_DIR || null;
const UPLOADS_DIR = STORAGE_DIR
  ? path.join(STORAGE_DIR, 'uploads')
  : path.join(__dirname, 'public', 'uploads');

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true, limit: '20mb' }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));

// ---------- Upload handling ----------
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const id = req.params.id || req.body.id || 'tmp';
    const dir = path.join(UPLOADS_DIR, id);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, nanoid(10) + ext);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('Chỉ chấp nhận file ảnh'));
    cb(null, true);
  }
});

function getBaseUrl(req) {
  return `${req.protocol}://${req.get('host')}`;
}

function buildInvitationFromBody(body, existing) {
  const galleryKeep = [].concat(body.keepGallery || []).filter(Boolean);
  return {
    template: body.template || (existing && existing.template) || 'floral',
    groomName: body.groomName || '',
    brideName: body.brideName || '',
    groomFather: body.groomFather || '',
    groomMother: body.groomMother || '',
    brideFather: body.brideFather || '',
    brideMother: body.brideMother || '',
    eventDate: body.eventDate || '',
    ceremonyTime: body.ceremonyTime || '',
    receptionTime: body.receptionTime || '',
    venueName: body.venueName || '',
    venueAddress: body.venueAddress || '',
    mapUrl: body.mapUrl || '',
    message: body.message || '',
    rsvpPhone: body.rsvpPhone || '',
    rsvpNote: body.rsvpNote || '',
    mascot: body.mascot || 'car',
    flyingIcon: body.flyingIcon || 'dove',
    nameFont: body.nameFont || 'default',
    coverPhoto: (existing && existing.coverPhoto) || '',
    gallery: existing ? existing.gallery.filter(g => galleryKeep.includes(g)) : [],
    createdAt: (existing && existing.createdAt) || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

// ---------- Pages ----------

app.get('/', (req, res) => {
  res.render('index', { templates });
});

app.get('/tao-thiep', (req, res) => {
  const selectedTemplate = req.query.template || templates[0].id;
  res.render('editor', {
    templates,
    selectedTemplate,
    invitation: null,
    invitationId: null
  });
});

app.get('/sua/:id', (req, res) => {
  const invitation = getInvitation(req.params.id);
  if (!invitation) return res.status(404).send('Không tìm thấy thiệp cưới này.');
  res.render('editor', {
    templates,
    selectedTemplate: invitation.template,
    invitation,
    invitationId: req.params.id
  });
});

// Create new invitation
app.post('/api/invitations', upload.fields([
  { name: 'coverPhoto', maxCount: 1 },
  { name: 'gallery', maxCount: 20 }
]), (req, res) => {
  try {
    const id = nanoid(8);
    // move files that were uploaded under 'tmp' folder into the real id folder
    const tmpDir = path.join(UPLOADS_DIR, 'tmp');
    const finalDir = path.join(UPLOADS_DIR, id);
    fs.mkdirSync(finalDir, { recursive: true });

    const data = buildInvitationFromBody(req.body, null);

    if (req.files['coverPhoto'] && req.files['coverPhoto'][0]) {
      const f = req.files['coverPhoto'][0];
      const dest = path.join(finalDir, f.filename);
      fs.renameSync(f.path, dest);
      data.coverPhoto = `/uploads/${id}/${f.filename}`;
    }
    if (req.files['gallery']) {
      data.gallery = req.files['gallery'].map(f => {
        const dest = path.join(finalDir, f.filename);
        fs.renameSync(f.path, dest);
        return `/uploads/${id}/${f.filename}`;
      });
    }
    if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });

    saveInvitation(id, data);
    res.redirect(`/ket-qua/${id}`);
  } catch (err) {
    console.error(err);
    res.status(400).send('Có lỗi khi tạo thiệp: ' + err.message);
  }
});

// Update existing invitation
app.post('/api/invitations/:id/update', upload.fields([
  { name: 'coverPhoto', maxCount: 1 },
  { name: 'gallery', maxCount: 20 }
]), (req, res) => {
  const { id } = req.params;
  const existing = getInvitation(id);
  if (!existing) return res.status(404).send('Không tìm thấy thiệp cưới này.');

  try {
    const finalDir = path.join(UPLOADS_DIR, id);
    fs.mkdirSync(finalDir, { recursive: true });

    const data = buildInvitationFromBody(req.body, existing);

    if (req.files['coverPhoto'] && req.files['coverPhoto'][0]) {
      const f = req.files['coverPhoto'][0];
      data.coverPhoto = `/uploads/${id}/${f.filename}`;
    }
    if (req.files['gallery'] && req.files['gallery'].length) {
      const newOnes = req.files['gallery'].map(f => `/uploads/${id}/${f.filename}`);
      data.gallery = data.gallery.concat(newOnes);
    }

    saveInvitation(id, data);
    res.redirect(`/ket-qua/${id}`);
  } catch (err) {
    console.error(err);
    res.status(400).send('Có lỗi khi cập nhật thiệp: ' + err.message);
  }
});

app.get('/ket-qua/:id', async (req, res) => {
  const invitation = getInvitation(req.params.id);
  if (!invitation) return res.status(404).send('Không tìm thấy thiệp cưới này.');
  const shareUrl = `${getBaseUrl(req)}/thiep/${req.params.id}`;
  const qrDataUrl = await QRCode.toDataURL(shareUrl, { width: 320, margin: 1 });
  res.render('result', { id: req.params.id, invitation, shareUrl, qrDataUrl });
});

app.get('/api/invitations/:id/qr.png', async (req, res) => {
  const invitation = getInvitation(req.params.id);
  if (!invitation) return res.status(404).end();
  const shareUrl = `${getBaseUrl(req)}/thiep/${req.params.id}`;
  res.type('png');
  QRCode.toFileStream(res, shareUrl, { width: 600, margin: 1 });
});

app.get('/thiep/:id', (req, res) => {
  const invitation = getInvitation(req.params.id);
  if (!invitation) return res.status(404).render('notfound');
  res.render('invite', { invitation, id: req.params.id });
});

app.post('/api/invitations/:id/delete', (req, res) => {
  const { id } = req.params;
  deleteInvitation(id);
  const dir = path.join(UPLOADS_DIR, id);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  res.redirect('/');
});

app.get('/healthz', (req, res) => res.status(200).send('ok'));

app.listen(PORT, () => {
  console.log(`Thiệp cưới online đang chạy tại http://localhost:${PORT}`);
  console.log(`Ảnh upload lưu tại: ${UPLOADS_DIR}`);
});
