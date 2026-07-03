require('dotenv').config();

const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const QRCode = require('qrcode');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const { nanoid } = require('nanoid');

const { getInvitation, saveInvitation, deleteInvitation, readDB } = require('./src/db');
const templates = require('./src/templates');

const app = express();
app.set('trust proxy', 1); // behind Render's proxy — needed so req.protocol reports https correctly
const PORT = process.env.PORT || 3000;
// When STORAGE_DIR is set (e.g. a mounted persistent disk in production), uploads
// live there so they survive redeploys. Locally it defaults to public/uploads,
// matching where existing uploaded photos already are.
const STORAGE_DIR = process.env.STORAGE_DIR || null;
const UPLOADS_DIR = STORAGE_DIR
  ? path.join(STORAGE_DIR, 'uploads')
  : path.join(__dirname, 'public', 'uploads');

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-secret-change-me';
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true, limit: '20mb' }));
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));

// ---------- Auth ----------
app.use((req, res, next) => {
  req.user = null;
  const token = req.cookies.session;
  if (token) {
    try {
      const payload = jwt.verify(token, SESSION_SECRET);
      req.user = { ...payload, isAdmin: ADMIN_EMAILS.includes((payload.email || '').toLowerCase()) };
    } catch (err) {
      // expired/invalid token — treat as logged out
    }
  }
  res.locals.user = req.user;
  res.locals.googleClientId = GOOGLE_CLIENT_ID;
  res.locals.baseUrl = getBaseUrl(req);
  next();
});

function requireAuth(req, res, next) {
  if (!req.user) return res.redirect('/');
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || !req.user.isAdmin) return res.status(403).send('Bạn không có quyền truy cập trang này.');
  next();
}

function canEdit(req, invitation) {
  if (!req.user) return false;
  if (req.user.isAdmin) return true;
  return !!invitation.ownerEmail && invitation.ownerEmail.toLowerCase() === req.user.email.toLowerCase();
}

app.post('/auth/google/callback', async (req, res) => {
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: req.body.credential,
      audience: GOOGLE_CLIENT_ID
    });
    const payload = ticket.getPayload();
    const token = jwt.sign(
      { email: payload.email, name: payload.name, picture: payload.picture },
      SESSION_SECRET,
      { expiresIn: '30d' }
    );
    res.cookie('session', token, {
      httpOnly: true,
      maxAge: 30 * 24 * 60 * 60 * 1000,
      sameSite: 'lax',
      secure: req.protocol === 'https'
    });
    res.redirect('/cua-toi');
  } catch (err) {
    console.error('Đăng nhập Google thất bại:', err.message);
    res.redirect('/?loginError=1');
  }
});

app.get('/auth/logout', (req, res) => {
  res.clearCookie('session');
  res.redirect('/');
});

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
    ownerEmail: existing ? existing.ownerEmail : null,
    ownerName: existing ? existing.ownerName : null,
    createdAt: (existing && existing.createdAt) || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

// ---------- Pages ----------

app.get('/', (req, res) => {
  res.render('index', { templates });
});

app.get('/cua-toi', requireAuth, (req, res) => {
  const db = readDB();
  const mine = Object.entries(db.invitations)
    .filter(([, inv]) => inv.ownerEmail && inv.ownerEmail.toLowerCase() === req.user.email.toLowerCase())
    .map(([id, inv]) => ({ id, ...inv }))
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  res.render('dashboard', { invitations: mine, isAdminView: false });
});

app.get('/admin', requireAuth, requireAdmin, (req, res) => {
  const db = readDB();
  const all = Object.entries(db.invitations)
    .map(([id, inv]) => ({ id, ...inv }))
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  res.render('dashboard', { invitations: all, isAdminView: true });
});

app.get('/tao-thiep', requireAuth, (req, res) => {
  const selectedTemplate = req.query.template || templates[0].id;
  res.render('editor', {
    templates,
    selectedTemplate,
    invitation: null,
    invitationId: null
  });
});

app.get('/sua/:id', requireAuth, (req, res) => {
  const invitation = getInvitation(req.params.id);
  if (!invitation) return res.status(404).send('Không tìm thấy thiệp cưới này.');
  if (!canEdit(req, invitation)) return res.status(403).send('Bạn không có quyền sửa thiệp này.');
  res.render('editor', {
    templates,
    selectedTemplate: invitation.template,
    invitation,
    invitationId: req.params.id
  });
});

// Create new invitation
app.post('/api/invitations', requireAuth, upload.fields([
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
    data.ownerEmail = req.user.email;
    data.ownerName = req.user.name;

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
app.post('/api/invitations/:id/update', requireAuth, upload.fields([
  { name: 'coverPhoto', maxCount: 1 },
  { name: 'gallery', maxCount: 20 }
]), (req, res) => {
  const { id } = req.params;
  const existing = getInvitation(id);
  if (!existing) return res.status(404).send('Không tìm thấy thiệp cưới này.');
  if (!canEdit(req, existing)) return res.status(403).send('Bạn không có quyền sửa thiệp này.');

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

app.get('/ket-qua/:id', requireAuth, async (req, res) => {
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

app.post('/api/invitations/:id/delete', requireAuth, (req, res) => {
  const { id } = req.params;
  const existing = getInvitation(id);
  if (!existing) return res.redirect('/cua-toi');
  if (!canEdit(req, existing)) return res.status(403).send('Bạn không có quyền xoá thiệp này.');
  deleteInvitation(id);
  const dir = path.join(UPLOADS_DIR, id);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  res.redirect(req.user.isAdmin && req.get('referer') && req.get('referer').includes('/admin') ? '/admin' : '/cua-toi');
});

app.get('/healthz', (req, res) => res.status(200).send('ok'));

app.listen(PORT, () => {
  console.log(`Thiệp cưới online đang chạy tại http://localhost:${PORT}`);
  console.log(`Ảnh upload lưu tại: ${UPLOADS_DIR}`);
  console.log(GOOGLE_CLIENT_ID ? 'Google Sign-In: đã cấu hình' : 'Google Sign-In: CHƯA cấu hình (thiếu GOOGLE_CLIENT_ID)');
});
