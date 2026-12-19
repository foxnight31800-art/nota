// Menus déroulants pro : chaque <select> devient un bouton + feuille de choix animée
const sheet = document.createElement('div');
sheet.className = 'picksheet hidden';
sheet.innerHTML = '<div class="pbox"><div class="grab"></div><h3></h3><div class="plist2"></div></div>';
document.body.appendChild(sheet);
let current = null;
const close = () => { sheet.classList.remove('open'); setTimeout(() => sheet.classList.add('hidden'), 180); current = null; };
sheet.addEventListener('click', (e) => {
  if (e.target === sheet) return close();
  const o = e.target.closest('[data-v]'); if (!o || !current) return;
  current.value = o.dataset.v;
  current.dispatchEvent(new Event('input', { bubbles: true }));
  current.dispatchEvent(new Event('change', { bubbles: true }));
  refreshPicks(); close();
});
const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function open(sel, title) {
  current = sel;
  sheet.querySelector('h3').textContent = title;
  let h = '';
  for (const el of sel.children) {
    if (el.tagName === 'OPTGROUP') {
      h += `<div class="pgrp">${el.label}</div>`;
      for (const o of el.children) h += row(o, sel);
    } else h += row(el, sel);
  }
  const list = sheet.querySelector('.plist2'); list.innerHTML = h;
  sheet.classList.remove('hidden'); requestAnimationFrame(() => sheet.classList.add('open'));
  list.querySelector('.on')?.scrollIntoView({ block: 'center' });
}
const row = (o, sel) => `<button data-v="${o.value}" class="${o.value === sel.value ? 'on' : ''}"><span>${o.textContent}</span>${o.value === sel.value ? CHECK : ''}</button>`;

export function enhanceSelects(root = document) {
  for (const sel of root.querySelectorAll('select:not([data-pk])')) {
    sel.dataset.pk = '1';
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pick ' + (sel.className || ''); if (sel.id) b.id = sel.id + 'Btn';
    b.innerHTML = '<span class="pv"></span><svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    b.onclick = () => open(sel, sel.getAttribute('aria-label') || sel.closest('.field')?.querySelector('label')?.childNodes[0]?.textContent?.trim() || 'Choisir');
    sel.after(b); sel.hidden = true; sel._pk = b;
  }
  refreshPicks();
}
export function refreshPicks() {
  for (const sel of document.querySelectorAll('select[data-pk]')) {
    const o = sel.options[sel.selectedIndex];
    sel._pk.querySelector('.pv').textContent = o ? o.textContent : '';
  }
}
