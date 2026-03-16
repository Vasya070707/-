(async () => {
  // Этот проект работает через backend (Express + SQLite).
  // Пароли хешируются на сервере (bcrypt) и корректно сохраняются в БД.

  const nav = document.querySelector('[data-nav]');
  const toggle = document.querySelector('[data-nav-toggle]');

  if (nav && toggle) {
    const setExpanded = (expanded) => {
      toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      nav.classList.toggle('open', expanded);
    };

    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      setExpanded(!expanded);
    });

    document.addEventListener('click', (e) => {
      if (!nav.classList.contains('open')) return;
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (nav.contains(target) || toggle.contains(target)) return;
      setExpanded(false);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!nav.classList.contains('open')) return;
      setExpanded(false);
      toggle.focus();
    });
  }

  // Set aria-current on matching nav link
  const path = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  document.querySelectorAll('a[data-nav-link]').forEach((a) => {
    const href = (a.getAttribute('href') || '').toLowerCase();
    if (!href) return;
    if (href === path) a.setAttribute('aria-current', 'page');
  });

  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const toastRoot = (() => {
    let el = qs('[data-toasts]');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toasts';
      el.dataset.toasts = '1';
      document.body.appendChild(el);
    }
    return el;
  })();

  const toast = (variant, title, message) => {
    const el = document.createElement('div');
    el.className = `toast ${variant}`;
    el.innerHTML = `<strong></strong><span></span>`;
    qs('strong', el).textContent = title;
    qs('span', el).textContent = message || '';
    toastRoot.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  };

  // API через backend
  const api = {
    async get(url) {
      const r = await fetch(url, { credentials: 'include' });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(data.error || 'HTTP_ERROR'), { status: r.status, data });
      return data;
    },
    async post(url, body) {
      const r = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {})
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(data.error || 'HTTP_ERROR'), { status: r.status, data });
      return data;
    }
  };

  // Modal
  const modalBackdrop = (() => {
    const existing = qs('[data-modal-backdrop]');
    if (existing) return existing;
    const b = document.createElement('div');
    b.className = 'modal-backdrop';
    b.dataset.modalBackdrop = '1';
    b.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="Детали">
      <div class="modal-head">
        <div>
          <div class="kicker"><span class="dot"></span><span data-modal-kicker>Карточка</span></div>
          <h2 class="h2" style="margin-top:8px;" data-modal-title>Заголовок</h2>
          <p class="sub" style="margin-top:6px;" data-modal-sub>Описание</p>
        </div>
        <button class="icon-btn" type="button" aria-label="Закрыть" data-modal-close>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z"/></svg>
        </button>
      </div>
      <div class="modal-body" data-modal-body></div>
    </div>`;
    document.body.appendChild(b);
    return b;
  })();

  const openModal = ({ kicker, title, sub, bodyHtml }) => {
    qs('[data-modal-kicker]', modalBackdrop).textContent = kicker || 'Карточка';
    qs('[data-modal-title]', modalBackdrop).textContent = title || '';
    qs('[data-modal-sub]', modalBackdrop).textContent = sub || '';
    qs('[data-modal-body]', modalBackdrop).innerHTML = bodyHtml || '';
    modalBackdrop.classList.add('open');
    qs('[data-modal-close]', modalBackdrop).focus();
  };
  const closeModal = () => modalBackdrop.classList.remove('open');

  modalBackdrop.addEventListener('click', (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.dataset.modalClose) closeModal();
    if (t === modalBackdrop) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalBackdrop.classList.contains('open')) closeModal();
  });

  // Clickable cards
  qsa('.card[data-card]').forEach((card) => {
    card.classList.add('is-clickable');
    card.addEventListener('click', () => {
      const kicker = card.getAttribute('data-card-kicker') || 'Детали';
      const title = card.getAttribute('data-card-title') || qs('h3', card)?.textContent || 'Карточка';
      const sub = card.getAttribute('data-card-sub') || qs('p', card)?.textContent || '';
      const body = card.getAttribute('data-card-body') || card.innerHTML;
      openModal({ kicker, title, sub, bodyHtml: `<div class="card" style="padding:14px;">${body}</div>` });
    });
  });

  // Parallax (3 layers)
  const hero = qs('.hero');
  const layers = qsa('[data-parallax]', hero || document);
  if (hero && layers.length) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) {
      const apply = () => {
        const r = hero.getBoundingClientRect();
        const vh = window.innerHeight || 1;
        const progress = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
        layers.forEach((el) => {
          const depth = Number(el.getAttribute('data-parallax')) || 10;
          const y = (progress - 0.5) * depth * 10;
          el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
        });
      };
      apply();
      window.addEventListener('scroll', () => requestAnimationFrame(apply), { passive: true });
    }
  }

  // Notifications (on demand)
  async function notify(title, body) {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        return;
      }
    }
    if (Notification.permission !== 'granted') return;
    try {
      new Notification(title, { body });
    } catch {
      // ignored
    }
  }

  // Schedule: render from API and allow booking
  const scheduleMount = qs('[data-schedule-mount]');
  if (scheduleMount) {
    const render = (items) => {
      scheduleMount.innerHTML = '';
      if (!items.length) {
        scheduleMount.innerHTML = `
          <div class="card">
            <h3>Нет подходящих тренировок</h3>
            <p>Попробуйте изменить фильтр или зайдите позже, когда расписание обновится.</p>
          </div>
        `;
        return;
      }

      const wrap = document.createElement('div');
      wrap.className = 'cards';
      items.forEach((c) => {
        const free = Math.max(0, (c.spotsTotal || 0) - (c.spotsTaken || 0));
        const el = document.createElement('article');
        el.className = 'card';

        const disabled = free === 0;
        const btnAttrs = disabled
          ? 'class="btn small ghost" type="button" disabled aria-disabled="true"'
          : `class="btn small primary" type="button" data-book="${c.id}"`;
        const btnText = disabled ? 'Нет мест' : 'Записаться';
        const freeLabel = disabled ? 'Свободных мест нет' : `Свободно: ${free}`;

        el.innerHTML = `
          <div class="row">
            <span class="tag brand">${c.day}</span>
            <span class="tag mono">${c.time}</span>
          </div>
          <h3 style="margin-top:10px;">${c.title}</h3>
          <p>Тренер: <span class="muted">${c.coach}</span> · Уровень: <span class="muted">${c.level}</span> · ${c.durationMin} мин</p>
          <div class="meta" style="margin-top:12px;">
            <span class="tag mint">${freeLabel}</span>
            <button ${btnAttrs}>${btnText}</button>
          </div>
        `;
        wrap.appendChild(el);
      });
      scheduleMount.appendChild(wrap);
    };

    const load = async () => {
      const data = await api.get('/api/classes');
      return data.classes || [];
    };

    const state = { all: [], filter: 'all' };

    const applyFilter = () => {
      let items = state.all.slice();
      if (state.filter === 'weekdays') {
        items = items.filter((c) => !['Суббота', 'Воскресенье'].includes(c.day));
      } else if (state.filter === 'weekend') {
        items = items.filter((c) => ['Суббота', 'Воскресенье'].includes(c.day));
      }
      render(items);
    };

    const refresh = async () => {
      scheduleMount.innerHTML = `<div class="card"><h3>Загрузка…</h3><p>Подтягиваем расписание с сервера.</p></div>`;
      try {
        state.all = await load();
        applyFilter();
      } catch {
        scheduleMount.innerHTML = `<div class="card"><h3>Не удалось загрузить</h3><p>Запусти сервер и обнови страницу.</p></div>`;
      }
    };

    scheduleMount.addEventListener('click', async (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const id = t.getAttribute('data-book');
      if (!id) return;

      try {
        await api.post('/api/bookings', { classId: Number(id) });
        toast('ok', 'Запись подтверждена', 'Тренировка добавлена в личный кабинет.');
        notify('Цитадель: запись подтверждена', 'Тренировка добавлена в ЛК.');
        await refresh();
      } catch (err) {
        if (err?.status === 401) {
          toast('warn', 'Нужно войти', 'Открой ЛК и войди/зарегистрируйся, затем попробуй снова.');
          openModal({
            kicker: 'Запись',
            title: 'Авторизация',
            sub: 'Чтобы записаться на тренировку, нужно войти в личный кабинет.',
            bodyHtml: `<div class="card"><p>Перейди в <a class="btn small" href="account.html">ЛК</a>, затем вернись к расписанию.</p></div>`
          });
          return;
        }
        if (err?.status === 409) {
          const code = err?.data?.error;
          if (code === 'ALREADY_BOOKED') {
            toast('warn', 'Уже записаны', 'Эта тренировка уже есть в вашем ЛК.');
          } else if (code === 'NO_SPOTS_LEFT') {
            toast('warn', 'Мест нет', 'На эту тренировку больше нет свободных мест.');
          } else {
            toast('warn', 'Нельзя записаться', 'Запись сейчас недоступна, попробуйте другую тренировку.');
          }
          return;
        }
        toast('err', 'Ошибка', 'Не получилось записаться. Попробуй ещё раз.');
      }
    });

    // Фильтры по дням недели
    const filterChips = qsa('[data-filter]');
    if (filterChips.length) {
      const setFilter = (value) => {
        state.filter = value;
        filterChips.forEach((chip) => {
          const v = chip.getAttribute('data-filter') || 'all';
          chip.classList.toggle('active', v === value);
        });
        applyFilter();
      };
      filterChips.forEach((chip) => {
        chip.addEventListener('click', () => {
          const v = chip.getAttribute('data-filter') || 'all';
          setFilter(v);
        });
      });
    }

    refresh();
  }

  // Account: auth + show bookings
  const accountMount = qs('[data-account]');
  if (accountMount) {
    const ui = {
      userName: qs('[data-user-name]'),
      userPhone: qs('[data-user-phone]'),
      bookings: qs('[data-bookings]'),
      authBlock: qs('[data-auth-block]'),
      panelBlock: qs('[data-panel-block]'),
      logoutBtn: qs('[data-logout]')
    };

    const setLoggedIn = (user) => {
      if (ui.authBlock) ui.authBlock.style.display = 'none';
      if (ui.panelBlock) ui.panelBlock.style.display = '';
      if (ui.userName) ui.userName.textContent = user?.name || 'Пользователь';
      if (ui.userPhone) ui.userPhone.textContent = user?.phone || '';
    };
    const setLoggedOut = () => {
      if (ui.authBlock) ui.authBlock.style.display = '';
      if (ui.panelBlock) ui.panelBlock.style.display = 'none';
    };

    const renderBookings = (bookings) => {
      if (!ui.bookings) return;
      if (!bookings?.length) {
        ui.bookings.innerHTML = `<div class="card"><h3>Пока нет записей</h3><p>Открой «Расписание» и запишись на тренировку.</p></div>`;
        return;
      }
      const wrap = document.createElement('div');
      wrap.className = 'cards';
      bookings.forEach((b) => {
        const c = b.class;
        const el = document.createElement('article');
        el.className = 'card';
        el.innerHTML = `
          <div class="row">
            <span class="tag brand">${c.day}</span>
            <span class="tag mono">${c.time}</span>
          </div>
          <h3 style="margin-top:10px;">${c.title}</h3>
          <p>Тренер: <span class="muted">${c.coach}</span> · ${c.durationMin} мин</p>
          <div class="meta" style="margin-top:12px; gap:8px; flex-wrap:wrap;">
            <span class="tag mint">Статус: booked</span>
            <a class="btn small" href="schedule.html">Записаться ещё</a>
            <button type="button" class="btn ghost small" data-cancel="${b.classId}">Отменить</button>
          </div>
        `;
        wrap.appendChild(el);
      });
      ui.bookings.innerHTML = '';
      ui.bookings.appendChild(wrap);
    };

    const refreshMe = async () => {
      try {
        const me = await api.get('/api/auth/me');
        setLoggedIn(me.user);
        const b = await api.get('/api/bookings');
        renderBookings(b.bookings);
      } catch {
        setLoggedOut();
      }
    };

    const registerForm = qs('[data-register-form]');
    if (registerForm) {
      registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(registerForm);
        const name = String(fd.get('name') || '').trim();
        const phone = String(fd.get('phone') || '').trim();
        const password = String(fd.get('password') || '');

        if (!name || !phone || !password) {
          toast('warn', 'Заполните поля', 'Имя, телефон и пароль обязательны.');
          if (!name) qs('#reg-name')?.focus();
          else if (!phone) qs('#reg-phone')?.focus();
          else qs('#reg-password')?.focus();
          return;
        }
        if (password.length < 4) {
          toast('warn', 'Слишком короткий пароль', 'Минимум 4 символа.');
          qs('#reg-password')?.focus();
          return;
        }

        if (phone.toLowerCase() === 'admin') {
          toast('warn', 'Недопустимый логин', 'Логин "admin" зарезервирован для панели администратора.');
          qs('#reg-phone')?.focus();
          return;
        }

        const btn = qs('[data-auth-submit="register"]', registerForm);
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Регистрация...';
        }
        try {
          const r = await api.post('/api/auth/register', { name, phone, password });
          toast('ok', 'Добро пожаловать', 'Аккаунт создан. Можно записываться на тренировки.');
          await notify('Цитадель', 'Регистрация выполнена успешно.');
          setLoggedIn(r.user);
          const b = await api.get('/api/bookings');
          renderBookings(b.bookings);
        } catch (err) {
          if (err?.status === 409) return toast('warn', 'Телефон занят', 'Похоже, такой номер уже зарегистрирован.');
          toast('err', 'Ошибка регистрации', 'Проверь данные и попробуй снова.');
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = 'Зарегистрироваться';
          }
        }
      });
    }

    const loginForm = qs('[data-login-form]');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(loginForm);
        const phone = String(fd.get('phone') || '').trim();
        const password = String(fd.get('password') || '');

        if (!phone || !password) {
          toast('warn', 'Заполните поля', 'Телефон и пароль обязательны.');
          if (!phone) qs('#login-phone')?.focus();
          else qs('#login-password')?.focus();
          return;
        }

        // Админская учётка admin/admin → вход в админ‑панель (через сессию на сервере)
        if (phone.toLowerCase() === 'admin' && password === 'admin') {
          try {
            await api.post('/api/admin/login', { login: phone, password });
            location.href = 'admin.html';
            return;
          } catch {
            toast('err', 'Не получилось войти', 'Неверный логин или пароль администратора.');
            return;
          }
        }

        const btn = qs('[data-auth-submit="login"]', loginForm);
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Входим...';
        }
        try {
          const r = await api.post('/api/auth/login', { phone, password });
          toast('ok', 'Вход выполнен', 'Рады видеть вас в «Цитадели».');
          setLoggedIn(r.user);
          const b = await api.get('/api/bookings');
          renderBookings(b.bookings);
        } catch {
          toast('err', 'Не получилось войти', 'Неверный телефон или пароль.');
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = 'Войти';
          }
        }
      });
    }

    if (ui.logoutBtn) {
      ui.logoutBtn.addEventListener('click', async () => {
        await api.post('/api/auth/logout');
        toast('ok', 'Вы вышли', 'До встречи на тренировках.');
        setLoggedOut();
      });
    }

    // Отмена записи из ЛК
    if (ui.bookings) {
      ui.bookings.addEventListener('click', async (e) => {
        const t = e.target;
        if (!(t instanceof Element)) return;
        const id = t.getAttribute('data-cancel');
        if (!id) return;

        const confirmed = confirm('Отменить эту запись на тренировку?');
        if (!confirmed) return;

        try {
          await api.post(`/api/bookings/${id}/cancel`);
          toast('ok', 'Запись отменена', 'Тренировка удалена из вашего личного кабинета.');
          await refreshMe();
        } catch (err) {
          // Если запись уже не найдена на сервере, просто обновим список и покажем мягкое сообщение
          if (err?.status === 404) {
            toast('warn', 'Запись не найдена', 'Обновили список, актуальных записей может уже не быть.');
            await refreshMe();
            return;
          }
          toast('err', 'Не удалось отменить', 'Попробуйте обновить страницу и повторить попытку.');
        }
      });
    }

    // Переключатель вкладок вход/регистрация
    const tabs = qsa('[data-auth-tab]');
    const loginView = qs('[data-login-form]');
    const registerView = qs('[data-register-form]');
    if (tabs.length && loginView && registerView) {
      const switchTo = (mode) => {
        tabs.forEach((t) => {
          const isActive = t.getAttribute('data-auth-tab') === mode;
          t.classList.toggle('is-active', isActive);
          t.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });
        if (mode === 'login') {
          loginView.style.display = '';
          registerView.style.display = 'none';
          qs('#login-phone')?.focus();
        } else {
          loginView.style.display = 'none';
          registerView.style.display = '';
          qs('#reg-name')?.focus();
        }
      };
      tabs.forEach((t) => {
        t.addEventListener('click', () => {
          const mode = t.getAttribute('data-auth-tab') || 'login';
          switchTo(mode);
        });
      });
    }

    refreshMe();
  }

  // Admin panel: управление тренерами, тренировками и пользователями (всё через SQLite на сервере)
  const adminMount = qs('[data-admin]');
  if (adminMount) {
    // Проверка доступа
    try {
      await api.get('/api/admin/me');
    } catch {
      location.href = 'account.html';
      return;
    }

    const trainersTable = qs('[data-admin-trainers] tbody');
    const classesTable = qs('[data-admin-classes] tbody');
    const usersTable = qs('[data-admin-users] tbody');

    const renderTrainers = (trainers) => {
      if (!trainersTable) return;
      trainersTable.innerHTML = '';
      trainers.forEach((t) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${t.name}</td>
          <td>${t.speciality}</td>
          <td><button type="button" class="btn ghost small" data-remove-trainer="${t.id}">Удалить</button></td>
        `;
        trainersTable.appendChild(tr);
      });
    };

    const renderClasses = (classes) => {
      if (!classesTable) return;
      classesTable.innerHTML = '';
      classes.forEach((c) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${c.day}</td>
          <td>${c.time}</td>
          <td>${c.title}</td>
          <td>${c.coach}</td>
          <td><button type="button" class="btn ghost small" data-remove-class="${c.id}">Удалить</button></td>
        `;
        classesTable.appendChild(tr);
      });
    };

    const renderUsers = (users) => {
      if (!usersTable) return;
      usersTable.innerHTML = '';
      users.forEach((u) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${u.id}</td>
          <td>${u.name}</td>
          <td>${u.phone}</td>
          <td>${u.bookingsCount || 0}</td>
        `;
        usersTable.appendChild(tr);
      });
    };

    const refreshAll = async () => {
      const [t, c, u] = await Promise.all([
        api.get('/api/admin/trainers'),
        api.get('/api/admin/classes'),
        api.get('/api/admin/users')
      ]);
      renderTrainers(t.trainers || []);
      renderClasses(c.classes || []);
      renderUsers(u.users || []);
    };

    const addTrainerForm = qs('[data-admin-add-trainer]');
    if (addTrainerForm) {
      addTrainerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(addTrainerForm);
        const name = String(fd.get('name') || '').trim();
        const speciality = String(fd.get('spec') || '').trim();
        if (!name || !speciality) {
          toast('warn', 'Заполните поля', 'Имя и специализация тренера обязательны.');
          return;
        }
        try {
          await api.post('/api/admin/trainers', { name, speciality });
          addTrainerForm.reset();
          toast('ok', 'Тренер добавлен', 'Тренер сохранён в базе данных.');
          await refreshAll();
        } catch {
          toast('err', 'Ошибка', 'Не удалось добавить тренера.');
        }
      });
    }

    const addClassForm = qs('[data-admin-add-class]');
    if (addClassForm) {
      addClassForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(addClassForm);
        const day = String(fd.get('day') || '').trim();
        const time = String(fd.get('time') || '').trim();
        const title = String(fd.get('title') || '').trim();
        const coach = String(fd.get('coach') || '').trim();
        const level = String(fd.get('level') || '').trim();
        const durationMin = Number(fd.get('duration') || 0);
        if (!day || !time || !title || !coach || !level || !durationMin) {
          toast('warn', 'Заполните поля', 'Все поля тренировки обязательны.');
          return;
        }
        try {
          await api.post('/api/admin/classes', { day, time, title, coach, level, durationMin });
          addClassForm.reset();
          toast('ok', 'Тренировка добавлена', 'Тренировка сохранена в базе данных.');
          await refreshAll();
        } catch {
          toast('err', 'Ошибка', 'Не удалось добавить тренировку.');
        }
      });
    }

    if (trainersTable) {
      trainersTable.addEventListener('click', async (e) => {
        const t = e.target;
        if (!(t instanceof Element)) return;
        const idStr = t.getAttribute('data-remove-trainer');
        if (!idStr) return;
        const ok = confirm('Удалить этого тренера?');
        if (!ok) return;
        try {
          const r = await fetch(`/api/admin/trainers/${Number(idStr)}`, { method: 'DELETE', credentials: 'include' });
          if (!r.ok) throw new Error('HTTP_ERROR');
          toast('ok', 'Тренер удалён', 'Удалено из базы данных.');
          await refreshAll();
        } catch {
          toast('err', 'Ошибка', 'Не удалось удалить тренера.');
        }
      });
    }

    if (classesTable) {
      classesTable.addEventListener('click', async (e) => {
        const t = e.target;
        if (!(t instanceof Element)) return;
        const idStr = t.getAttribute('data-remove-class');
        if (!idStr) return;
        const ok = confirm('Удалить эту тренировку и все записи на неё?');
        if (!ok) return;
        try {
          const r = await fetch(`/api/admin/classes/${Number(idStr)}`, { method: 'DELETE', credentials: 'include' });
          if (!r.ok) throw new Error('HTTP_ERROR');
          toast('ok', 'Тренировка удалена', 'Удалено из базы данных.');
          await refreshAll();
        } catch {
          toast('err', 'Ошибка', 'Не удалось удалить тренировку.');
        }
      });
    }

    refreshAll().catch(() => {
      toast('err', 'Ошибка', 'Не удалось загрузить данные админ‑панели.');
    });
  }

  // Страница "Команда": вывод тренеров из базы данных
  const teamList = qs('[data-team-list]');
  if (teamList) {
    const renderTeam = (trainers) => {
      teamList.innerHTML = '';
      if (!trainers.length) {
        teamList.innerHTML = `
          <article class="card">
            <h3>Пока нет тренеров</h3>
            <p>Зайдите в админ‑панель (логин admin/admin), чтобы добавить тренерский состав.</p>
          </article>
        `;
        return;
      }
      trainers.forEach((t) => {
        const card = document.createElement('article');
        card.className = 'card';
        card.innerHTML = `
          <span class="tag brand">Тренер</span>
          <h3>${t.name}</h3>
          <p>${t.speciality}</p>
          <div class="meta">
            <span class="tag mint">${t.speciality}</span>
          </div>
        `;
        teamList.appendChild(card);
      });
    };

    api.get('/api/trainers')
      .then((data) => renderTeam(data.trainers || []))
      .catch(() => {
        teamList.innerHTML = `
          <article class="card">
            <h3>Не удалось загрузить тренеров</h3>
            <p>Запустите сервер и обновите страницу.</p>
          </article>
        `;
      });
  }
})();

