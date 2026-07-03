(function () {
  var PARTICLE_TYPES = {
    floral: 'petal', minimal: null, classic: 'spark', green: 'leaf',
    luxury: 'spark', pastel: 'bubble', rustic: 'firefly', ocean: 'bubble'
  };

  function getThemeId(root) {
    var match = Array.prototype.find.call(root.classList, function (c) { return c.indexOf('theme-') === 0; });
    return match ? match.replace('theme-', '') : null;
  }

  function spawnParticles(root) {
    var layer = root.querySelector('.particle-layer');
    if (!layer) return;
    layer.innerHTML = '';
    var type = PARTICLE_TYPES[getThemeId(root)];
    if (!type) return;
    var count = 14;
    for (var i = 0; i < count; i++) {
      var p = document.createElement('span');
      p.className = 'particle ' + type;
      var left = Math.random() * 100;
      var duration = 7 + Math.random() * 9;
      var delay = Math.random() * duration;
      var scale = (0.6 + Math.random() * 0.8).toFixed(2);
      p.style.left = left + '%';
      p.style.animationDuration = duration + 's';
      p.style.animationDelay = '-' + delay.toFixed(2) + 's';
      p.style.transform = 'scale(' + scale + ')';
      if (type === 'bubble') { p.style.top = 'auto'; p.style.bottom = '-8%'; }
      layer.appendChild(p);
    }
  }

  function initReveal(root, scrollRoot) {
    var items = root.querySelectorAll('.reveal');
    if (!items.length) return;
    if (!('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('in-view'); });
      return;
    }
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add('in-view'); obs.unobserve(entry.target); }
      });
    }, { root: scrollRoot || null, threshold: 0.15 });
    items.forEach(function (el) { obs.observe(el); });
  }

  function initScrollProgress(root, scrollRoot) {
    var bar = root.querySelector('.scroll-progress-bar');
    if (!bar) return;
    var target = scrollRoot || window;
    function update() {
      var scrollTop, scrollHeight, clientHeight;
      if (scrollRoot) {
        scrollTop = scrollRoot.scrollTop;
        scrollHeight = scrollRoot.scrollHeight;
        clientHeight = scrollRoot.clientHeight;
      } else {
        scrollTop = window.scrollY || document.documentElement.scrollTop;
        scrollHeight = document.documentElement.scrollHeight;
        clientHeight = window.innerHeight;
      }
      var max = scrollHeight - clientHeight;
      var pct = max > 0 ? Math.min(100, (scrollTop / max) * 100) : 0;
      bar.style.width = pct + '%';
    }
    target.addEventListener('scroll', update, { passive: true });
    update();
  }

  function initCountdown(root) {
    var el = root.querySelector('#countdown');
    if (!el || !el.dataset.date) return;
    var target = new Date(el.dataset.date + 'T' + (el.dataset.time || '00:00') + ':00');
    if (isNaN(target.getTime())) return;
    var dEl = root.querySelector('#cd-days');
    var hEl = root.querySelector('#cd-hours');
    var mEl = root.querySelector('#cd-mins');
    var sEl = root.querySelector('#cd-secs');
    if (el._timer) clearInterval(el._timer);

    function tick() {
      var diff = target.getTime() - Date.now();
      if (diff <= 0) {
        dEl.textContent = hEl.textContent = mEl.textContent = sEl.textContent = '0';
        clearInterval(el._timer);
        return;
      }
      var days = Math.floor(diff / (1000 * 60 * 60 * 24));
      var hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      var mins = Math.floor((diff / (1000 * 60)) % 60);
      var secs = Math.floor((diff / 1000) % 60);
      dEl.textContent = days;
      hEl.textContent = String(hours).padStart(2, '0');
      mEl.textContent = String(mins).padStart(2, '0');
      sEl.textContent = String(secs).padStart(2, '0');
    }
    tick();
    el._timer = setInterval(tick, 1000);
  }

  function initLightbox(root) {
    var lightbox = root.querySelector('#lightbox') || document.getElementById('lightbox');
    if (!lightbox) return;
    var lightboxImg = lightbox.querySelector('#lightbox-img');
    var closeBtn = lightbox.querySelector('#lightbox-close');
    root.querySelectorAll('.gallery-item img').forEach(function (img) {
      if (img._lightboxBound) return;
      img._lightboxBound = true;
      img.addEventListener('click', function () {
        lightboxImg.src = img.src;
        lightbox.classList.add('open');
      });
    });
    function close() { lightbox.classList.remove('open'); lightboxImg.src = ''; }
    if (!lightbox._bound) {
      lightbox._bound = true;
      closeBtn.addEventListener('click', close);
      lightbox.addEventListener('click', function (e) { if (e.target === lightbox) close(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    }
  }

  var FLYER_ICONS = {
    dove: ['🕊️', '🕊️'],
    butterfly: ['🦋', '🦋'],
    heart: ['💖', '💕']
  };

  function initFlyer(root, scrollRoot) {
    if (root._flyer) return root._flyer;
    var container = scrollRoot || document.body;
    var flyer = document.createElement('div');
    flyer.className = 'dove-flyer';
    container.appendChild(flyer);
    root._flyer = flyer;

    function applyIcon() {
      var icons = FLYER_ICONS[root.dataset.flyer];
      flyer.innerHTML = icons
        ? '<span class="dove-flap">' + icons[0] + '</span><span class="dove-flap dove-2">' + icons[1] + '</span>'
        : '';
    }
    flyer._applyIcon = applyIcon;
    applyIcon();

    var scrollTarget = scrollRoot || window;
    var ticking = false;
    var prevLeft = 40;

    function isEnabled() { return !!FLYER_ICONS[root.dataset.flyer]; }

    function update() {
      ticking = false;
      if (!isEnabled()) { flyer.style.display = 'none'; return; }
      flyer.style.display = 'flex';
      var scrollTop, scrollHeight, clientHeight;
      if (scrollRoot) {
        scrollTop = scrollRoot.scrollTop; scrollHeight = scrollRoot.scrollHeight; clientHeight = scrollRoot.clientHeight;
      } else {
        scrollTop = window.scrollY || document.documentElement.scrollTop;
        scrollHeight = document.documentElement.scrollHeight; clientHeight = window.innerHeight;
      }
      var max = scrollHeight - clientHeight;
      var frac = max > 0 ? Math.min(1, scrollTop / max) : 0;
      var left = 12 + 66 * (0.5 + 0.5 * Math.sin(frac * Math.PI * 4));
      var top = 10 + 50 * (0.5 + 0.5 * Math.sin(frac * Math.PI * 6 + 1.2));
      flyer.style.left = left + '%';
      flyer.style.top = top + '%';
      flyer.style.transform = left < prevLeft ? 'scaleX(-1)' : 'scaleX(1)';
      prevLeft = left;
    }
    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }
    scrollTarget.addEventListener('scroll', onScroll, { passive: true });
    update();
    return flyer;
  }

  var MASCOT_HTML = {
    car: '<span class="mascot-icon drive">&#128663;<i class="mascot-trail">&#128149;</i></span>',
    bike: '<span class="mascot-icon drive">&#128690;<i class="mascot-trail">&#128144;</i></span>',
    balloon:
      '<span class="mascot-icon rise" style="left:18%;animation-duration:11s;animation-delay:-1s;">&#127880;</span>' +
      '<span class="mascot-icon rise" style="left:48%;animation-duration:13s;animation-delay:-5s;">&#127880;</span>' +
      '<span class="mascot-icon rise" style="left:74%;animation-duration:9s;animation-delay:-3s;">&#127880;</span>',
    none: ''
  };

  function renderMascot(scene, type) {
    if (!scene) return;
    scene.innerHTML = MASCOT_HTML[type] || '';
    scene.style.display = (type && type !== 'none') ? '' : 'none';
  }

  function initInviteWrap(root) {
    var scrollRoot = root.closest('.phone-scroll');
    spawnParticles(root);
    initReveal(root, scrollRoot);
    initScrollProgress(root, scrollRoot);
    initCountdown(root);
    initLightbox(root.parentElement || root);
    initFlyer(root, scrollRoot);
  }

  document.querySelectorAll('.invite-wrap').forEach(initInviteWrap);

  function setFlyerIcon(root, type) {
    root.dataset.flyer = type;
    if (root._flyer && root._flyer._applyIcon) root._flyer._applyIcon();
  }

  // Exposed so the editor can re-spawn particles / restart the countdown /
  // re-render the mascot / swap the flying icon when the user edits things live.
  window.WeddingFX = {
    refresh: initInviteWrap,
    spawnParticles: spawnParticles,
    initCountdown: initCountdown,
    renderMascot: renderMascot,
    setFlyerIcon: setFlyerIcon
  };
})();
