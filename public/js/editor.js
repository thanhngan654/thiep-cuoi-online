(function () {
  var DAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

  function fmtDate(value) {
    if (!value) return '';
    var dt = new Date(value + 'T00:00:00');
    if (isNaN(dt.getTime())) return '';
    return DAYS[dt.getDay()] + ', ngày ' + String(dt.getDate()).padStart(2, '0') +
      ' tháng ' + String(dt.getMonth() + 1).padStart(2, '0') + ' năm ' + dt.getFullYear();
  }

  function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  function setText(id, text) { var e = document.getElementById(id); if (e) e.textContent = text; }

  function syncAll() {
    setText('pvBride', val('brideName') || 'Cô Dâu');
    setText('pvGroom', val('groomName') || 'Chú Rể');
    var dateText = fmtDate(val('eventDate'));
    setText('pvDate', dateText);
    setText('pvDate2', dateText);
    setText('pvMessage', val('message') || 'Tình yêu là khi hai trái tim hòa chung một nhịp đập. Chúng tôi trân trọng kính mời bạn đến chung vui trong ngày trọng đại của đời mình.');

    setText('pvGroomFather', val('groomFather') ? 'Ông: ' + val('groomFather') : '');
    setText('pvGroomMother', val('groomMother') ? 'Bà: ' + val('groomMother') : '');
    setText('pvBrideFather', val('brideFather') ? 'Ông: ' + val('brideFather') : '');
    setText('pvBrideMother', val('brideMother') ? 'Bà: ' + val('brideMother') : '');
    var familiesFilled = val('groomFather') || val('groomMother') || val('brideFather') || val('brideMother');
    document.getElementById('pvFamilies').style.display = familiesFilled ? '' : 'none';
    document.getElementById('pvFamiliesDivider').style.display = familiesFilled ? '' : 'none';

    setText('pvReception', val('receptionTime') ? 'Giờ đón khách: ' + val('receptionTime') : '');
    setText('pvCeremony', val('ceremonyTime') ? 'Giờ làm lễ: ' + val('ceremonyTime') : '');
    setText('pvVenueName', val('venueName'));
    setText('pvVenueAddress', val('venueAddress'));

    var rsvpNote = val('rsvpNote');
    var rsvpPhone = val('rsvpPhone');
    setText('pvRsvpNote', rsvpNote);
    setText('pvRsvpPhone', rsvpPhone ? 'Gọi ' + rsvpPhone : '');
    document.getElementById('pvRsvp').style.display = (rsvpNote || rsvpPhone) ? '' : 'none';
    document.getElementById('pvRsvpDivider').style.display = (rsvpNote || rsvpPhone) ? '' : 'none';

    var gallerySection = document.getElementById('pvGallerySection');
    var hasGallery = document.getElementById('pvGallery').children.length > 0;
    gallerySection.style.display = hasGallery ? '' : 'none';
    document.getElementById('pvGalleryDivider').style.display = hasGallery ? '' : 'none';

    var countdownEl = document.getElementById('countdown');
    countdownEl.dataset.date = val('eventDate');
    countdownEl.dataset.time = val('ceremonyTime') || '00:00';
    if (window.WeddingFX) window.WeddingFX.initCountdown(document.getElementById('previewWrap'));
  }

  ['brideName', 'groomName', 'groomFather', 'groomMother', 'brideFather', 'brideMother',
   'message', 'eventDate', 'receptionTime', 'ceremonyTime', 'venueName', 'venueAddress',
   'rsvpNote', 'rsvpPhone'].forEach(function (id) {
    var e = document.getElementById(id);
    if (e) e.addEventListener('input', syncAll);
  });

  // ---------- Template switch ----------
  var templateInput = document.getElementById('templateInput');
  var previewWrap = document.getElementById('previewWrap');
  document.querySelectorAll('.template-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.template-pill').forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      var t = btn.dataset.template;
      templateInput.value = t;
      previewWrap.className = 'invite-wrap theme-' + t;
      if (window.WeddingFX) window.WeddingFX.spawnParticles(previewWrap);
    });
  });

  // ---------- Cover photo preview ----------
  var coverInput = document.getElementById('coverPhoto');
  var pvHero = document.getElementById('pvHero');
  if (coverInput) {
    coverInput.addEventListener('change', function () {
      var file = coverInput.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (e) {
        pvHero.style.backgroundImage = "url('" + e.target.result + "')";
      };
      reader.readAsDataURL(file);
    });
  }

  // ---------- Gallery preview ----------
  var pvGallery = document.getElementById('pvGallery');
  var galleryInput = document.getElementById('galleryInput');

  function addGalleryItem(src, key) {
    var div = document.createElement('div');
    div.className = 'gallery-item';
    if (key) div.dataset.key = key;
    var img = document.createElement('img');
    img.src = src;
    div.appendChild(img);
    pvGallery.appendChild(div);
    document.getElementById('pvGallerySection').style.display = '';
  }

  (window.__initialGallery || []).forEach(function (photo) {
    addGalleryItem(photo, photo);
  });

  document.querySelectorAll('.existing-photo input[type=checkbox]').forEach(function (cb) {
    cb.addEventListener('change', function () {
      var item = pvGallery.querySelector('[data-key="' + cb.value + '"]');
      if (item) item.style.display = cb.checked ? '' : 'none';
      cb.closest('.existing-photo').style.opacity = cb.checked ? '1' : '0.3';
    });
  });

  if (galleryInput) {
    galleryInput.addEventListener('change', function () {
      Array.from(galleryInput.files).forEach(function (file) {
        var reader = new FileReader();
        reader.onload = function (e) { addGalleryItem(e.target.result); };
        reader.readAsDataURL(file);
      });
    });
  }

  // ---------- Flying icon + mascot ----------
  var flyerSelect = document.getElementById('flyingIcon');
  if (flyerSelect) {
    flyerSelect.addEventListener('change', function () {
      if (window.WeddingFX) window.WeddingFX.setFlyerIcon(previewWrap, flyerSelect.value);
    });
  }

  var mascotSelect = document.getElementById('mascot');
  var pvMascotScene = document.getElementById('pvMascotScene');
  function updateMascot() {
    if (window.WeddingFX && mascotSelect) window.WeddingFX.renderMascot(pvMascotScene, mascotSelect.value);
  }
  if (mascotSelect) mascotSelect.addEventListener('change', updateMascot);
  updateMascot();

  var nameFontSelect = document.getElementById('nameFont');
  if (nameFontSelect) {
    nameFontSelect.addEventListener('change', function () {
      previewWrap.dataset.nameFont = nameFontSelect.value;
    });
  }

  syncAll();
})();
