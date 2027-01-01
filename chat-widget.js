// "Ask AI Ant": a floating chat that answers questions about the site, via the
// consult-ant-chat Cloudflare Worker (which calls Claude). Load with `defer` after
// chat-widget.css; it adds its own markup to the page.
// The conversation is kept for the browser tab session, so it follows visitors between pages.
// A page that opens the chat its own way (the Festive Walk's Ant character) loads the script with
// data-launcher="none": the avatar button is left out, and the page calls window.siteChat.open()
// and listens for the "site-chat:close" event on document.
// A page with its own agent (the Skyrim Census) can also set data-path (the Worker route), data-storage-key,
// data-title, data-greeting, data-placeholder, data-pending and data-avatar. Each answer is announced with a
// "site-chat:reply" event on document, whose detail.actions lists any changes the agent wants the page to make.
(function () {
  'use strict';

  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var SCRIPT = document.currentScript;
  var ENDPOINT = (LOCAL ? 'http://localhost:8787' : 'https://consult-ant-chat.consult-ant.workers.dev') + setting('path', '');
  var STORAGE_KEY = setting('storage-key', 'consult-ant-chat');
  var MAX_CHARS = 1000; // matches the Worker's limit
  var TITLE = setting('title', 'Ask AI Ant');
  var GREETING = setting('greeting', 'Ask me about the projects on this site, how they were built, or what I’m working on.');
  // Links in replies keep their label only for these hosts: this site, wherever it's served from, my LinkedIn,
  // and the wiki behind the Skyrim Census.
  var TRUSTED_HOSTS = ['consult-ant.github.io', 'linkedin.com', 'www.linkedin.com', 'en.uesp.net', location.hostname];
  var GENERIC_ERROR = 'Something went wrong. Please try again.';

  var LAUNCHER = !(SCRIPT && SCRIPT.getAttribute('data-launcher') === 'none');
  var history = loadHistory();
  var returnFocus = null;
  var busy = false;
  var actions = []; // what the latest answer asked the page to do

  // ---- Markup -------------------------------------------------------------
  // The avatar sits beside this script at the site root, whatever the page's depth.
  var AVATAR = setting('avatar', '')
    ? new URL(setting('avatar', ''), location.href).href
    : new URL('assets/ai-ant-cartoon.jpg', (SCRIPT && SCRIPT.src) || location.href).href;

  var toggle = el('button', {
    type: 'button',
    class: 'site-chat-toggle',
    'aria-label': TITLE,
    title: TITLE,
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
  var title = el('h2', { id: 'site-chat-title', class: 'site-chat__title' }, TITLE);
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
    placeholder: setting('placeholder', 'Ask about my projects…')
  });
  var sendButton = el('button', { type: 'submit', class: 'button button--primary' }, 'Send');
  form.append(label, input, sendButton);

  var note = el('p', { class: 'site-chat__note' },
    'Answers are AI-generated and can be wrong. Your questions are sent to Anthropic’s Claude.');

  panel.append(header, log, announcer, form, note);
  if (LAUNCHER) document.body.append(toggle);
  document.body.append(panel);
  renderLog();

  // For pages that open the chat themselves, without the avatar button.
  window.siteChat = {
    open: openChat,
    close: function () { if (!panel.hidden) closeChat(); },
    isOpen: function () { return !panel.hidden; },
    // Asks a question for the visitor, such as one of a page's suggestions.
    ask: function (question) { if (!busy) { openChat(); ask(question); } }
  };

  // ---- Behaviour ----------------------------------------------------------
  toggle.addEventListener('click', openChat);
  closeButton.addEventListener('click', function () { closeChat(); });
  panel.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeChat({ byEscape: true });
    }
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
    if (!LAUNCHER && panel.hidden) returnFocus = document.activeElement;
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    scrollToEnd();
    input.focus();
  }

  function closeChat(how) {
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    if (LAUNCHER) {
      toggle.focus();
    } else {
      if (returnFocus && returnFocus !== document.body && returnFocus.isConnected) returnFocus.focus();
      else if (panel.contains(document.activeElement)) document.activeElement.blur();
      returnFocus = null;
    }
    document.dispatchEvent(new CustomEvent('site-chat:close', { detail: { byEscape: !!(how && how.byEscape) } }));
  }

  async function ask(question) {
    busy = true;
    sendButton.disabled = true;
    input.value = '';

    history.push({ role: 'user', content: question });
    addMessage('user', question);
    var bubble = addMessage('assistant', setting('pending', 'Thinking…'));
    bubble.classList.add('site-chat__msg--pending');

    try {
      var reply = await streamReply(function (textSoFar) {
        bubble.classList.remove('site-chat__msg--pending');
        renderText(bubble, textSoFar);
        scrollToEnd();
      });
      bubble.classList.remove('site-chat__msg--pending');
      renderText(bubble, reply);
      history.push({ role: 'assistant', content: reply });
      saveHistory();
      announcer.textContent = reply;
      document.dispatchEvent(new CustomEvent('site-chat:reply', { detail: { actions: actions } }));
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
    actions = [];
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
      if (Array.isArray(data.actions)) actions = data.actions;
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
      // Visitors' own messages stay as typed; only replies get formatting.
      if (message.role === 'user') {
        addMessage('user', message.content);
      } else {
        renderText(addMessage(message.role, ''), message.content);
      }
    });
  }

  function addMessage(role, text) {
    // A div, as formatted replies hold paragraphs and lists.
    var bubble = el('div', { class: 'site-chat__msg site-chat__msg--' + role }, text);
    log.append(bubble);
    scrollToEnd();
    return bubble;
  }

  // Shows a message with light Markdown formatting: paragraphs, "-" and "1." lists,
  // **bold**, [text](url) links and bare web addresses. Builds DOM nodes and never
  // uses innerHTML, so a reply can't inject markup. Only http(s) links are made.
  function renderText(container, text) {
    container.textContent = '';
    var lines = text.replace(/\r\n?/g, '\n').split('\n');
    var block = null; // the paragraph or list being filled

    lines.forEach(function (rawLine) {
      var line = rawLine.trim();
      var bullet = /^[-*•]\s+(.*)$/.exec(line);
      var numbered = /^\d+[.)]\s+(.*)$/.exec(line);
      var heading = /^#{1,6}\s+(.*)$/.exec(line);

      if (!line) {
        block = null;
      } else if (bullet || numbered) {
        var tag = bullet ? 'UL' : 'OL';
        if (!block || block.tagName !== tag) {
          block = el(tag.toLowerCase(), { class: 'site-chat__list' });
          container.append(block);
        }
        var item = el('li', {});
        renderInline(item, (bullet || numbered)[1]);
        block.append(item);
      } else if (heading) {
        var title = el('p', { class: 'site-chat__para' });
        var strong = el('strong', {});
        renderInline(strong, heading[1]);
        title.append(strong);
        container.append(title);
        block = null;
      } else {
        if (!block || block.tagName !== 'P') {
          block = el('p', { class: 'site-chat__para' });
          container.append(block);
        } else {
          block.append(el('br', {}));
        }
        renderInline(block, line);
      }
    });
  }

  function renderInline(container, text) {
    var pattern = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|(https?:\/\/[^\s<>"')\]]+)/g;
    var last = 0;
    var match;
    while ((match = pattern.exec(text)) !== null) {
      var end = match.index + match[0].length;
      container.append(text.slice(last, match.index));
      if (match[1] !== undefined) {
        // Only trusted links keep their label; others show where they really go.
        if (isTrusted(match[2])) {
          container.append(makeLink(match[2], match[1]));
        } else {
          container.append(match[1] + ' (', makeLink(match[2], match[2]), ')');
        }
      } else if (match[3] !== undefined) {
        var strong = el('strong', {});
        renderInline(strong, match[3]);
        container.append(strong);
      } else {
        // A bare address: leave trailing punctuation out of the link.
        var url = match[4].replace(/[.,;:!?]+$/, '');
        container.append(makeLink(url, url));
        end = match.index + url.length;
        pattern.lastIndex = end;
      }
      last = end;
    }
    container.append(text.slice(last));
  }

  function isTrusted(url) {
    try {
      var parsed = new URL(url);
      return parsed.protocol === 'https:' && TRUSTED_HOSTS.indexOf(parsed.hostname) !== -1;
    } catch (ignore) {
      return false;
    }
  }

  function makeLink(url, label) {
    var link = el('a', { href: url }, label);
    var external = true;
    try { external = new URL(url).origin !== location.origin; } catch (ignore) {}
    if (external) {
      link.target = '_blank';
      link.rel = 'noopener';
    }
    return link;
  }

  function scrollToEnd() {
    log.scrollTop = log.scrollHeight;
  }

  // ---- Helpers ------------------------------------------------------------
  function setting(name, fallback) {
    return (SCRIPT && SCRIPT.getAttribute('data-' + name)) || fallback;
  }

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
