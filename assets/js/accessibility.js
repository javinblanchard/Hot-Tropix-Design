const initializeAccessibility = () => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  if (window.jQuery) {
    window.jQuery.fx.off = reducedMotion.matches;
    reducedMotion.addEventListener('change', () => { window.jQuery.fx.off = reducedMotion.matches; });
  }
  document.querySelectorAll('header h6').forEach(heading => {
    const label = document.createElement('span');
    label.className = 'ht-phone-label';
    label.textContent = heading.textContent;
    heading.replaceWith(label);
  });
  document.querySelectorAll('a[href^="tel:"]').forEach(link => {
    if (!link.textContent.trim() && !link.hasAttribute('aria-label')) link.setAttribute('aria-label', 'Call Hot Tropix Auto Spa at (614) 582-1971');
  });
  const footer = document.querySelector('footer');
  if (footer && !footer.querySelector('a[href="/accessibility.html"]')) {
    const help = document.createElement('a');
    help.href = '/accessibility.html';
    help.className = 'ht-accessibility-help';
    help.textContent = 'Accessibility assistance';
    (footer.querySelector('.copy-right') || footer).append(help);
  }
  document.querySelectorAll('img[src$="prev.svg"], img[src$="next.svg"]').forEach(image => { image.alt = ''; });
  const introduction = document.querySelector('body > p.visually-hidden');
  if (introduction) document.querySelector('main')?.prepend(introduction);
  document.querySelectorAll('main h4').forEach(heading => {
    const replacement = document.createElement('h2');
    for (const attr of heading.attributes) replacement.setAttribute(attr.name, attr.value);
    replacement.style.fontSize = getComputedStyle(heading).fontSize;
    replacement.append(...heading.childNodes);
    heading.replaceWith(replacement);
  });
  document.querySelectorAll('.ak-accordion-title').forEach((title, index) => {
    const panel = title.nextElementSibling;
    if (!panel?.classList.contains('ak-accordion-tab')) return;
    const question = title.textContent.trim();
    let heading = title.querySelector('h2,h3,h4,h5,h6');
    if (heading) {
      const replacement = document.createElement('h3');
      replacement.style.fontSize = '20px';
      heading.replaceWith(replacement);
      heading = replacement;
    }
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = question;
    panel.id ||= `faq-answer-${index}`;
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-expanded', String(title.classList.contains('active')));
    panel.hidden = !title.classList.contains('active');
    if (heading) heading.replaceChildren(button);
    else title.replaceChildren(button);
    // Replace the template's mouse-only handler with a single native control.
    window.jQuery?.(title).off('click');
    button.addEventListener('click', () => {
      const open = button.getAttribute('aria-expanded') !== 'true';
      title.parentElement.parentElement.querySelectorAll('.ak-accordion-title').forEach(other => {
        const expanded = other === title && open;
        other.classList.toggle('active', expanded);
        other.querySelector('button').setAttribute('aria-expanded', String(expanded));
        const answer = other.nextElementSibling;
        answer.hidden = !expanded;
        answer.style.display = expanded ? 'block' : 'none';
      });
    });
  });

  document.querySelectorAll('video[autoplay]').forEach(video => {
    video.setAttribute('aria-hidden', 'true');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ht-motion-toggle';
    video.parentElement.style.position = 'relative';
    video.after(button);
    const sync = () => { button.textContent = video.paused ? 'Play background video' : 'Pause background video'; };
    const applyPreference = () => { if (reducedMotion.matches) { video.autoplay = false; video.pause(); } sync(); };
    button.addEventListener('click', () => {
      if (video.paused) video.play().catch(sync);
      else video.pause();
    });
    video.addEventListener('play', sync);
    video.addEventListener('pause', sync);
    reducedMotion.addEventListener('change', applyPreference);
    applyPreference();
  });

  document.querySelectorAll('.ht-gallery-count').forEach(label => label.setAttribute('role', 'status'));
  document.querySelectorAll('.ht-filter').forEach(button => {
    button.removeAttribute('aria-selected');
    button.setAttribute('aria-pressed', String(button.classList.contains('is-active')));
  });

  const gallery = document.getElementById('htGallery');
  if (gallery) {
    const dialog = document.createElement('dialog');
    dialog.className = 'ht-gallery-dialog';
    dialog.setAttribute('aria-labelledby', 'gallery-dialog-title');
    dialog.innerHTML = '<div class="ht-dialog-toolbar"><h2 id="gallery-dialog-title">Project photo</h2><button type="button" data-action="previous" aria-label="Previous photo">Previous</button><button type="button" data-action="next" aria-label="Next photo">Next</button><button type="button" data-action="close" autofocus>Close</button></div><img alt=""><p role="status"></p>';
    document.body.append(dialog);
    const image = dialog.querySelector('img');
    const caption = dialog.querySelector('p');
    let slides = [], current = 0, opener;
    function render() {
      const slide = slides[current];
      image.src = slide.href;
      image.alt = slide.querySelector('img').alt;
      caption.textContent = `${current + 1} of ${slides.length}: ${image.alt}`;
      dialog.querySelector('[data-action="previous"]').disabled = slides.length < 2;
      dialog.querySelector('[data-action="next"]').disabled = slides.length < 2;
    }
    gallery.addEventListener('click', event => {
      const item = event.target.closest('.ht-gallery-item');
      if (!item) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      slides = Array.from(gallery.querySelectorAll('.ht-gallery-item')).filter(slide => slide.getClientRects().length);
      current = slides.indexOf(item);
      opener = item;
      render();
      dialog.showModal();
    }, true);
    dialog.addEventListener('click', event => {
      const action = event.target.closest('button')?.dataset.action;
      if (action === 'close') dialog.close();
      else if (action) { current = (current + (action === 'next' ? 1 : -1) + slides.length) % slides.length; render(); }
    });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Tab') {
        const buttons = Array.from(dialog.querySelectorAll('button:not(:disabled)'));
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        current = (current + (event.key === 'ArrowRight' ? 1 : -1) + slides.length) % slides.length;
        render();
      }
    });
    dialog.addEventListener('close', () => opener?.focus());
  }

  document.querySelectorAll('.ak-nav').forEach((nav, index) => {
    const toggle = nav.querySelector('.ak-munu_toggle');
    if (!toggle) return;
    const list = nav.querySelector('.ak-nav_list');
    list.id ||= `site-navigation-${index}`;
    toggle.setAttribute('aria-controls', list.id);
    nav.querySelectorAll('.menu-item-has-children').forEach((item, itemIndex) => {
      const submenu = item.querySelector('ul');
      const button = item.querySelector('.ak-munu_dropdown_toggle');
      if (submenu && button) {
        submenu.id ||= `service-navigation-${index}-${itemIndex}`;
        button.setAttribute('aria-controls', submenu.id);
      }
    });
    // Record same-page destinations before the template closes the mobile menu.
    nav.addEventListener('click', event => {
      const link = event.target.closest('a[href]');
      if (!link || toggle.getAttribute('aria-expanded') !== 'true') return;
      const destination = new URL(link.href, location.href);
      if (destination.origin !== location.origin || destination.pathname !== location.pathname || !destination.hash) return;
      const target = document.getElementById(decodeURIComponent(destination.hash.slice(1)));
      if (target) setTimeout(() => {
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus({preventScroll: true});
        target.scrollIntoView({block: 'start'});
      }, 0);
    }, true);
    nav.addEventListener('keydown', event => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        toggle.click();
        toggle.focus();
      }
      if (event.key === 'Tab' && toggle.getAttribute('aria-expanded') === 'true') {
        const controls = Array.from(nav.querySelectorAll('a,button')).filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    const background = new Map();
    const sync = () => {
      const open = matchMedia('(max-width: 1199.98px)').matches && toggle.getAttribute('aria-expanded') === 'true';
      nav.setAttribute('role', open ? 'dialog' : 'navigation');
      nav.setAttribute('aria-label', open ? 'Navigation menu' : 'Main navigation');
      if (open) {
        nav.setAttribute('aria-modal', 'true');
        // Isolate every sibling branch, including legal links and header actions.
        for (let branch = nav; branch.parentElement && branch !== document.body; branch = branch.parentElement) {
          for (const sibling of branch.parentElement.children) {
            if (sibling === branch || /^(SCRIPT|STYLE|LINK|DIALOG)$/.test(sibling.tagName)) continue;
            if (!background.has(sibling)) background.set(sibling, sibling.inert);
            sibling.inert = true;
          }
        }
      } else {
        nav.removeAttribute('aria-modal');
        background.forEach((wasInert, el) => { el.inert = wasInert; });
        background.clear();
      }
    };
    new MutationObserver(sync).observe(toggle, {attributes: true, attributeFilter: ['aria-expanded']});
    window.addEventListener('resize', sync);
    const mobile = matchMedia('(max-width: 1199.98px)');
    mobile.addEventListener('change', () => {
      nav.querySelectorAll('.ak-nav_list, .ak-nav_list ul').forEach(list => { list.style.display = ''; });
      toggle.classList.remove('ak-toggle_active');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open navigation menu');
      document.body.classList.remove('ht-menu-open');
      nav.querySelectorAll('.ak-munu_dropdown_toggle').forEach(button => {
        button.classList.remove('active');
        button.setAttribute('aria-expanded', 'false');
      });
      sync();
    });
    sync();
  });
  const callbar = document.querySelector('.ht-mobile-callbar');
  if (callbar) {
    const region = document.createElement('aside');
    region.setAttribute('aria-label', 'Call for an estimate');
    callbar.before(region);
    region.append(callbar);
  }
};
if (window.jQuery) window.jQuery(initializeAccessibility);
else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initializeAccessibility);
else initializeAccessibility();
