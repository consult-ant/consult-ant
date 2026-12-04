// "Ask AI Ant": a floating chat that answers questions about the site, via the
// consult-ant-chat Cloudflare Worker (which calls Claude). Load with `defer` after
// chat-widget.css; it adds its own markup to the page.
// The conversation is kept for the browser tab session, so it follows visitors between pages.
(function () {
  'use strict';

  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var ENDPOINT = LOCAL ? 'http://localhost:8787' : 'https://consult-ant-chat.consult-ant.workers.dev';
  var STORAGE_KEY = 'consult-ant-chat';
  var MAX_CHARS = 1000; // matches the Worker's limit
  var GREETING = 'Ask me about the projects on this site, how they were built, or what I’m working on.';
  var GENERIC_ERROR = 'Something went wrong. Please try again.';

  var history = loadHistory();
  var busy = false;

  // ---- Markup -------------------------------------------------------------
  // The avatar sits beside this script at the site root, whatever the page's depth.
  var AVATAR = new URL('assets/ai-ant-cartoon.jpg', (document.currentScript && document.currentScript.src) || location.href).href;

  var toggle = el('button', {
    type: 'button',
    class: 'site-chat-toggle',
    'aria-label': 'Ask AI Ant',
    title: 'Ask AI Ant',
    'aria-expanded': 'false',
    'aria-controls': 'site-chat-panel'
  });
  toggle.append(el('img', { src: AVATAR, alt: '', width: '64', height: '64', decoding: 'async' }));

  var panel = el('section', {
    id: 'site-chat-panel',
    class: 'site-chat',
    role: 'dialog',
    'aria-modal': 'false',
    'aria-labelledby': 'site-chat-title',
    hidden: ''
  });

  var header = el('div', { class: 'site-chat__header' });
  var title = el('h2', { id: 'site-chat-title', class: 'site-chat__title' }, 'Ask AI Ant');
  var resetButton = el('button', { type: 'button', class: 'button button--quiet' }, 'New chat');
  var closeButton = el('button', { type: 'button', class: 'button button--quiet', 'aria-label': 'Close chat' }, '✕');
  var headerAvatar = el('img', { class: 'site-chat__avatar', src: AVATAR, alt: '', width: '40', height: '40', decoding: 'async' });
  header.append(headerAvatar, title, resetButton, closeButton);

  var log = el('div', { class: 'site-chat__log' });
  var announcer = el('p', { class: 'site-chat__sr', 'aria-live': 'polite' });

  var form = el('form', { class: 'site-chat__form' });
  var label = el('label', { class: 'site-chat__sr', for: 'site-chat-input' }, 'Your question');
  var input = el('textarea', {
    id: 'site-chat-input',
    class: 'site-chat__input',
    rows: '1',
    maxlength: String(MAX_CHARS),
    placeholder: 'Ask about my projects…'
  });
  var sendButton = el('button', { type: 'submit', class: 'button button--primary' }, 'Send');
  form.append(label, input, sendButton);

  var note = el('p', { class: 'site-chat__note' },
    'Answers are AI-generated and can be wrong. Your questions are sent to Anthropic’s Claude.');

  panel.append(header, log, announcer, form, note);
  document.body.append(toggle, panel);
  renderLog();

  // ---- Behaviour ----------------------------------------------------------
  toggle.addEventListener('click', openChat);
  closeButton.addEventListener('click', closeChat);
  panel.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeChat();
  });

  resetButton.addEventListener('click', function () {
    if (busy) return;
    history = [];
    saveHistory();
    renderLog();
    input.focus();
  });

  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var question = input.value.trim();
    if (!question || busy) return;
    ask(question);
  });

  function openChat() {
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    scrollToEnd();
    input.focus();
  }

  function closeChat() {
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  }

  async function ask(question) {
    busy = true;
    sendButton.disabled = true;
    input.value = '';

    history.push({ role: 'user', content: question });
    addMessage('user', question);
    var bubble = addMessage('assistant', 'Thinking…');
    bubble.classList.add('site-chat__msg--pending');

    try {
      var reply = await streamReply(function (textSoFar) {
        bubble.classList.remove('site-chat__msg--pending');
        bubble.textContent = textSoFar;
        scrollToEnd();
      });
      bubble.classList.remove('site-chat__msg--pending');
      renderText(bubble, reply);
      history.push({ role: 'assistant', content: reply });
      saveHistory();
      announcer.textContent = reply;
    } catch (error) {
      // Drop the unanswered question so the conversation stays valid, and offer it back for a retry.
      history.pop();
      bubble.className = 'site-chat__msg site-chat__msg--error';
      bubble.textContent = error.message || GENERIC_ERROR;
      announcer.textContent = bubble.textContent;
      if (!input.value) input.value = question;
    } finally {
      busy = false;
      sendButton.disabled = false;
      scrollToEnd();
      input.focus();
    }
  }

  // Sends the conversation and reads the Worker's answer: either one JSON reply,
  // or a newline-delimited JSON stream.
  async function streamReply(onText) {
    var response;
    try {
      response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history })
      });
    } catch (networkError) {
      throw new Error('I can’t reach the chat service right now. Please try again later.');
    }

    if (!response.ok || !response.body) {
      var message = GENERIC_ERROR;
      try { message = (await response.json()).error || message; } catch (ignore) {}
      throw new Error(message);
    }

    // A Worker that answers in one piece sends {"reply": "..."} as plain JSON.
    if (/^application\/json/i.test(response.headers.get('Content-Type') || '')) {
      var data;
      try { data = await response.json(); } catch (ignore) { throw new Error(GENERIC_ERROR); }
      if (data && data.error) throw new Error(data.error);
      var whole = data && typeof data.reply === 'string' ? data.reply.trim() : '';
      if (!whole) throw new Error(GENERIC_ERROR);
      onText(whole);
      return whole;
    }

    // Otherwise read the streamed reply: one JSON event per line.
    var reader = response.body.getReader();
    var decoder = new TextDecoder();
    var buffer = '';
    var text = '';
    var finished = false;

    while (true) {
      var chunk = await reader.read();
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      var newline;
      while ((newline = buffer.indexOf('\n')) !== -1) {
        var line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        var event = JSON.parse(line);
        if (typeof event.t === 'string') {
          text += event.t;
          onText(text);
        } else if (event.refusal) {
          text = event.refusal;
          finished = true;
        } else if (event.error) {
          throw new Error(event.error);
        } else if (event.done) {
          finished = true;
        }
      }
    }

    if (!finished || !text.trim()) throw new Error(GENERIC_ERROR);
    return text.trim();
  }

  // ---- Rendering ----------------------------------------------------------
  function renderLog() {
    log.textContent = '';
    addMessage('assistant', GREETING);
    history.forEach(function (message) {
      var bubble = addMessage(message.role, '');
      renderText(bubble, message.content);
    });
  }

  function addMessage(role, text) {
    var bubble = el('p', { class: 'site-chat__msg site-chat__msg--' + role }, text);
    log.append(bubble);
    scrollToEnd();
    return bubble;
  }

  // Shows text with web addresses turned into links. Never uses innerHTML for replies.
  function renderText(container, text) {
    container.textContent = '';
    var pattern = /https?:\/\/[^\s<>"')\]]+/g;
    var last = 0;
    var match;
    while ((match = pattern.exec(text)) !== null) {
      var url = match[0].replace(/[.,;:!?]+$/, '');
      container.append(text.slice(last, match.index));
      var link = el('a', { href: url }, url);
      var external = true;
      try { external = new URL(url).origin !== location.origin; } catch (ignore) {}
      if (external) {
        link.target = '_blank';
        link.rel = 'noopener';
      }
      container.append(link);
      last = match.index + url.length;
      pattern.lastIndex = last;
    }
    container.append(text.slice(last));
  }

  function scrollToEnd() {
    log.scrollTop = log.scrollHeight;
  }

  // ---- Helpers ------------------------------------------------------------
  function el(tag, attributes, text) {
    var node = document.createElement(tag);
    Object.keys(attributes || {}).forEach(function (name) {
      node.setAttribute(name, attributes[name]);
    });
    if (text) node.textContent = text;
    return node;
  }

  function loadHistory() {
    try {
      var saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
      return Array.isArray(saved) ? saved : [];
    } catch (ignore) {
      return [];
    }
  }

  function saveHistory() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch (ignore) {
      // Storage may be unavailable (private mode); the chat still works for this page.
    }
  }
})();
