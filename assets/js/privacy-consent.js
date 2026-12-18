(function () {
  'use strict';
  var key = 'ht-ad-consent';
  var version = 1;
  var lifetime = 180 * 24 * 60 * 60 * 1000;
  var active = false;
  var choice = readChoice();
  var panel;
  var opener;

  function gpc() { return navigator.globalPrivacyControl === true; }
  function readChoice() {
    try {
      var saved = JSON.parse(localStorage.getItem(key));
      if (saved && saved.version === version && typeof saved.ads === 'boolean' &&
          typeof saved.time === 'number' && saved.time <= Date.now() && Date.now() - saved.time < lifetime) return saved;
    } catch (_) { /* Storage unavailable: keep tracking off by default. */ }
    return null;
  }
  function allowed() { return !!choice && choice.ads && !gpc() && Date.now() - choice.time < lifetime; }
  function save(ads) {
    choice = { version: version, ads: ads, time: Date.now() };
    try { localStorage.setItem(key, JSON.stringify(choice)); } catch (_) { /* This page only. */ }
  }
  function clearAdCookies() {
    // Only remove accessible advertising cookies belonging to this site.
    var domains = [''];
    var parts = location.hostname.split('.');
    for (var i = 0; i < parts.length - 1; i++) domains.push(parts.slice(i).join('.'));
    var paths = ['/'];
    var segments = location.pathname.split('/');
    for (var j = 1; j < segments.length; j++) paths.push(segments.slice(0, j).join('/') + '/');
    document.cookie.split(';').forEach(function (cookie) {
      var name = cookie.split('=')[0].trim();
      if (!/^(_gcl_|_gac_|_gads|_gpi)/.test(name)) return;
      domains.forEach(function (domain) {
        paths.forEach(function (path) {
          document.cookie = name + '=; Max-Age=0; path=' + path + (domain ? '; domain=' + domain : '') + '; SameSite=Lax';
        });
      });
    });
  }
  function startAds() {
    if (active || !allowed()) return;
    active = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    // Basic Consent Mode: no Google script or cookieless pings before acceptance.
    window.gtag('consent', 'default', {
      ad_storage: 'denied', ad_user_data: 'denied',
      ad_personalization: 'denied', analytics_storage: 'denied'
    });
    window.gtag('set', 'ads_data_redaction', true);
    window.gtag('consent', 'update', {
      ad_storage: 'granted', ad_user_data: 'granted',
      ad_personalization: 'denied', analytics_storage: 'denied'
    });
    window.gtag('js', new Date());
    window.gtag('config', 'AW-18403630469', { allow_ad_personalization_signals: false });
    var tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=AW-18403630469';
    document.head.appendChild(tag);
    var phone = document.createElement('script');
    phone.src = '/assets/js/google-ads-phone.js';
    document.head.appendChild(phone);
  }
  function stopAds() {
    clearAdCookies();
    if (!active) return;
    // Reload unloads Google's listeners and restores the original business number.
    // Do not send a consent update through a loaded tag: that can send a denied ping.
    active = false;
    window.gtag = function () {};
    window.dataLayer = [];
    location.reload();
  }
  window.hotTropixAdsAllowed = allowed;
  window.hotTropixTrackEvent = function (event) {
    if (active && allowed()) window.dataLayer.push(event);
  };
  window.hotTropixTrackConversion = function () {
    // Never queue a declined visitor's conversion for a later acceptance.
    if (!active || !allowed()) return;
    window.gtag('event', 'conversion', { send_to: 'AW-18403630469/8hj8CO2V5OUcEIW7xMdE' });
  };
  function choose(ads) {
    save(ads && !gpc());
    panel.close();
    if (opener) opener.focus();
    if (allowed()) startAds(); else stopAds();
  }
  function showSettings(trigger) {
    opener = trigger || document.activeElement;
    var signal = gpc();
    panel.querySelector('[data-accept]').disabled = signal;
    panel.querySelector('[data-gpc]').hidden = !signal;
    panel.querySelector('[data-state]').textContent = signal ? 'Advertising measurement is off.' :
      (allowed() ? 'Advertising measurement is currently on. Turning it off reloads this page; finish any unsent message first.' : 'Advertising measurement is currently off.');
    if (!panel.open) panel.showModal();
  }
  function init() {
    panel = document.createElement('dialog');
    panel.className = 'ht-consent';
    panel.setAttribute('aria-labelledby', 'ht-consent-title');
    panel.setAttribute('aria-describedby', 'ht-consent-description');
    panel.innerHTML = '<h2 id="ht-consent-title">Your privacy choices</h2>' +
      '<p id="ht-consent-description">With your permission, we use Google Ads cookies to measure ad results, including calls and successful contact form submissions. Google receives browsing and device information for this measurement. Personalized advertising is disabled.</p>' +
      '<p>You can use the website and contact us without accepting. We save your choice on this browser for 180 days. Change it anytime using Privacy settings.</p>' +
      '<p><a href="/privacy.html">Read our privacy policy</a></p>' +
      '<p data-state></p><p data-gpc hidden>Global Privacy Control is enabled in your browser. We honor this signal by keeping advertising tracking off.</p>' +
      '<div class="ht-consent-actions"><button type="button" data-reject autofocus>Reject advertising</button>' +
      '<button type="button" data-accept>Accept advertising measurement</button>' +
      '<button type="button" data-close>Close</button></div>';
    document.body.appendChild(panel);
    panel.querySelector('[data-reject]').addEventListener('click', function () { choose(false); });
    panel.querySelector('[data-accept]').addEventListener('click', function () { choose(true); });
    panel.querySelector('[data-close]').addEventListener('click', function () { panel.close(); });
    panel.addEventListener('close', function () { if (opener && opener.isConnected) opener.focus(); });
    panel.addEventListener('keydown', function (event) {
      if (event.key !== 'Tab') return;
      var controls = panel.querySelectorAll('a[href], button:not(:disabled)');
      var first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    document.querySelectorAll('[data-privacy-settings]').forEach(function (button) {
      button.addEventListener('click', function () { showSettings(button); });
    });
    if (gpc()) { save(false); stopAds(); }
    else if (allowed()) startAds();
    else clearAdCookies();
    if (!choice) showSettings();
    window.addEventListener('storage', function (event) {
      if (event.key !== key && event.key !== null) return;
      choice = readChoice();
      if (allowed()) startAds(); else stopAds();
    });
    // Recheck on a return to the tab and when a saved permission expires.
    function recheck() {
      if (!allowed()) {
        if (gpc()) save(false);
        stopAds();
      }
    }
    window.addEventListener('pageshow', recheck);
    document.addEventListener('visibilitychange', recheck);
    setInterval(recheck, 60000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
