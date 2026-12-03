/* 仅保存显示和入口偏好。记忆、模型凭证、外发授权继续由各自流程处理。 */
const KEY = 'piaogen-r3-display-preferences-v1';
const defaults = Object.freeze({ entry: 'ai', large: false, quiet: false, opaque: false, stream: true });
const entries = { ai: '助手', today: '今天', cases: '案卷', assets: '资产' };

function readSaved() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (!raw || raw.version !== 1) return null;
    const values = { ...defaults };
    if (Object.hasOwn(entries, raw.entry)) values.entry = raw.entry;
    for (const key of ['large', 'quiet', 'opaque', 'stream']) {
      if (typeof raw[key] === 'boolean') values[key] = raw[key];
    }
    return values;
  } catch {
    return null;
  }
}

function preferencesMarkup(values) {
  const options = Object.entries(entries).map(([id, label]) =>
    `<option value="${id}"${values.entry === id ? ' selected' : ''}>${label}</option>`).join('');
  const toggle = (name, label) => `<label class="choice-row"><input type="checkbox" id="pref-${name}"${values[name] ? ' checked' : ''}><span>${label}</span></label>`;
  return `<div class="preferences-form"><p>只保存这几项使用偏好。记忆保存和模型发送需要另行确认。</p>
    <label class="field" for="pref-entry"><span>下次打开先看</span><select id="pref-entry">${options}</select></label>
    <fieldset><legend>显示与回复</legend>${toggle('large','加大正文和说明文字')}${toggle('quiet','安静模式')}${toggle('opaque','降低透明度')}${toggle('stream','模型回复默认逐步显示')}</fieldset>
    </div>`;
}

export function mountPreferences({ modal, apply, notify }) {
  const saved = readSaved();
  let values = saved || { ...defaults };
  const firstUse = document.querySelector('#first-preferences');
  firstUse.hidden = Boolean(saved);
  apply(values);

  function save(next) {
    values = next;
    apply(next);
    firstUse.hidden = true;
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: 1, ...next }));
      return true;
    } catch {
      return false;
    }
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-preferences]');
    if (event.target.closest('[data-preferences-skip]')) {
      const stored = save(values);
      document.querySelector('.brand').focus({preventScroll:true});
      notify(stored ? '已按当前偏好继续，之后可在「我的」修改。' : '已按当前偏好继续，本机存储暂不可用。');
      return;
    }
    if (!trigger) return;
    modal(trigger.closest('#first-preferences') ? '第一次打开，想先看什么？' : '使用偏好', preferencesMarkup(values), '保存使用偏好', () => {
      const selected = document.querySelector('#pref-entry').value;
      const next = { entry: Object.hasOwn(entries, selected) ? selected : defaults.entry };
      for (const key of ['large', 'quiet', 'opaque', 'stream']) next[key] = document.querySelector(`#pref-${key}`).checked;
      const stored = save(next);
      notify(stored ? '已保存。起始页在下次打开时生效。' : '偏好已在本次会话生效，本机存储暂不可用。');
      return true;
    });
  });

  return { entry: values.entry };
}
