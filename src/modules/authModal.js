import { signInWithEmail, signUpWithEmail, signInWithOtp } from '../services/supabase.js';

let authModalEl = null;

export function openAuthModal(onSuccessCallback = null) {
    if (authModalEl) authModalEl.remove();

    const modal = document.createElement('div');
    modal.id = 'm-auth-modal';
    modal.className = 'm-action-sheet-backdrop';

    // Email works both in the browser and in the Telegram mini app.
    let busy = false;

    function renderModalContent() {
        modal.innerHTML = `
        <div class="m-action-sheet m-auth-sheet">
            <div class="m-action-sheet-handle"></div>
            
            <div class="m-action-sheet-header">
                <div class="m-auth-sheet-title-group">
                    <div class="m-action-sheet-title">Синхронизация и аккаунт</div>
                    <div class="m-action-sheet-author">Сохраняйте личную полку между устройствами</div>
                </div>
                <button type="button" class="m-action-sheet-close" aria-label="Закрыть"><i class="ph ph-x"></i></button>
            </div>

            <div class="m-auth-body">
                <!-- Ошибка/Уведомление -->
                <div id="m-auth-alert" role="status" aria-live="polite" class="m-auth-alert hidden"></div>

                ${renderTabBody()}
            </div>
        </div>`;

        attachEvents();
    }

    function renderTabBody() {

        // Email вкладка (Вход / Регистрация / Без пароля)
        return `
            <div class="m-auth-email-pane">
            <p class="m-auth-help">Для общей полки войдите с одной почтой на всех устройствах. Внутри Telegram используйте почту и пароль.</p>
            <div class="m-auth-subtabs">
                <button type="button" class="m-auth-subtab active" data-subtab="login">Вход</button>
                <button type="button" class="m-auth-subtab" data-subtab="register">Регистрация</button>
                <button type="button" class="m-auth-subtab" data-subtab="magic">Без пароля</button>
            </div>

            <!-- Форма входа / регистрации -->
            <form id="m-auth-email-form" class="m-auth-form">
                <div class="m-auth-field" id="m-field-username" style="display:none;">
                    <label class="m-auth-label" for="m-auth-name">Ваше имя читателя</label>
                    <input type="text" id="m-auth-name" name="username" autocomplete="nickname" class="m-auth-input" placeholder="Александр" />
                </div>
                <div class="m-auth-field">
                    <label class="m-auth-label" for="m-auth-email">Электронная почта</label>
                    <input type="email" id="m-auth-email" name="email" autocapitalize="none" spellcheck="false" class="m-auth-input" placeholder="reader@example.com" required autocomplete="email" />
                </div>
                <div class="m-auth-field" id="m-field-password">
                    <div class="m-auth-label-row">
                        <label class="m-auth-label" for="m-auth-pass">Пароль</label>
                    </div>
                    <div class="m-auth-input-wrap">
                        <input type="password" id="m-auth-pass" name="password" class="m-auth-input" placeholder="Минимум 6 символов" required autocomplete="current-password" />
                        <button type="button" class="m-auth-show-pass-btn" id="m-btn-toggle-pass" aria-label="Показать или скрыть пароль"><i class="ph ph-eye"></i></button>
                    </div>
                </div>
                <div class="m-auth-btn-row">
                    <button type="submit" class="m-auth-submit-btn" id="m-btn-submit-email">
                        <i class="ph ph-sign-in"></i> <span id="m-submit-text">Войти</span>
                    </button>
                </div>
            </form>
        </div>`;
    }

    function showAlert(msg, isError = true) {
        const el = modal.querySelector('#m-auth-alert');
        if (!el) return;
        el.textContent = msg;
        el.className = `m-auth-alert ${isError ? 'error' : 'success'}`;
        el.classList.remove('hidden');
    }

    function clearAlert() {
        const el = modal.querySelector('#m-auth-alert');
        if (el) {
            el.textContent = '';
            el.classList.add('hidden');
        }
    }

    function close() {
        modal.classList.remove('open');
        setTimeout(() => {
            modal.remove();
            if (authModalEl === modal) authModalEl = null;
        }, 250);
    }

    function attachEvents() {
        modal.querySelector('.m-action-sheet-close')?.addEventListener('click', close);
        modal.addEventListener('click', e => {
            if (e.target === modal) close();
        });

        // Сабтабы Email (Вход / Регистрация / Без пароля)
        let emailMode = 'login'; // 'login' | 'register' | 'magic'
        modal.querySelectorAll('.m-auth-subtab').forEach(st => {
            st.addEventListener('click', () => {
                if (busy) return;
                modal.querySelectorAll('.m-auth-subtab').forEach(b => b.classList.remove('active'));
                st.classList.add('active');
                emailMode = st.dataset.subtab;
                clearAlert();

                const userField = modal.querySelector('#m-field-username');
                const passField = modal.querySelector('#m-field-password');
                const password = modal.querySelector('#m-auth-pass');
                password.disabled = emailMode === 'magic';
                password.required = !password.disabled;
                password.autocomplete = emailMode === 'register' ? 'new-password' : 'current-password';
                password.type = 'password';
                modal.querySelector('#m-btn-toggle-pass i').className = 'ph ph-eye';
                if (password.disabled) password.value = '';
                const submitText = modal.querySelector('#m-submit-text');
                const submitBtnIcon = modal.querySelector('#m-btn-submit-email i');

                if (emailMode === 'login') {
                    if (userField) userField.style.display = 'none';
                    if (passField) passField.style.display = 'block';
                    if (submitText) submitText.textContent = 'Войти';
                    if (submitBtnIcon) submitBtnIcon.className = 'ph ph-sign-in';
                } else if (emailMode === 'register') {
                    if (userField) userField.style.display = 'block';
                    if (passField) passField.style.display = 'block';
                    if (submitText) submitText.textContent = 'Зарегистрироваться';
                    if (submitBtnIcon) submitBtnIcon.className = 'ph ph-user-plus';
                } else if (emailMode === 'magic') {
                    if (userField) userField.style.display = 'none';
                    if (passField) passField.style.display = 'none';
                    if (submitText) submitText.textContent = 'Отправить ссылку для входа';
                    if (submitBtnIcon) submitBtnIcon.className = 'ph ph-paper-plane-tilt';
                }
            });
        });

        // Показать/скрыть пароль
        modal.querySelector('#m-btn-toggle-pass')?.addEventListener('click', () => {
            const passInput = modal.querySelector('#m-auth-pass');
            const icon = modal.querySelector('#m-btn-toggle-pass i');
            if (passInput) {
                if (passInput.type === 'password') {
                    passInput.type = 'text';
                    icon.className = 'ph ph-eye-slash';
                } else {
                    passInput.type = 'password';
                    icon.className = 'ph ph-eye';
                }
            }
        });

        // Отправка формы Email
        modal.querySelector('#m-auth-email-form')?.addEventListener('submit', async e => {
            e.preventDefault();
            if (busy) return;
            clearAlert();

            const email = modal.querySelector('#m-auth-email')?.value.trim();
            const pass = modal.querySelector('#m-auth-pass')?.value;
            const username = modal.querySelector('#m-auth-name')?.value.trim();
            const submitBtn = modal.querySelector('#m-btn-submit-email');

            if (!email) {
                showAlert('Укажите корректный email');
                return;
            }

            busy = true;
            submitBtn.disabled = true;
            const origHtml = submitBtn.innerHTML;
            submitBtn.innerHTML = '<i class="ph ph-spinner-gap ph-spin"></i> Загрузка...';

            try {
                if (emailMode === 'magic') {
                    await signInWithOtp(email);
                    showAlert('Проверьте почту. Откройте ссылку на том устройстве, где хотите войти. Если письма нет, проверьте папку «Спам».', false);
                    return;
                }
                if (!pass) throw new Error('Введите пароль');
                if (emailMode === 'register' && pass.length < 6) throw new Error('Пароль должен содержать от 6 символов');
                const result = emailMode === 'register'
                    ? await signUpWithEmail(email, pass, username)
                    : await signInWithEmail(email, pass);
                if (!result?.session) {
                    if (emailMode !== 'register') throw new Error('Вход не завершён. Повторите попытку.');
                    showAlert('Для завершения регистрации подтвердите почту по ссылке из письма. Если аккаунт уже есть, выберите «Вход».', false);
                    return;
                }
                close();
                onSuccessCallback?.();
            } catch (err) {
                showAlert(mapAuthErrorMessage(err.message));
            } finally {
                busy = false;
                submitBtn.disabled = false;
                submitBtn.innerHTML = origHtml;
            }
        });
    }

    renderModalContent();
    document.body.appendChild(modal);
    authModalEl = modal;

    requestAnimationFrame(() => modal.classList.add('open'));
}

function mapAuthErrorMessage(msg) {
    if (!msg) return 'Произошла ошибка при авторизации';
    if (/fetch|network|load failed|timed? ?out|abort/i.test(msg)) return 'Сервис входа недоступен. Проверьте связь и повторите попытку позже.';
    if (/email not confirmed/i.test(msg)) return 'Подтвердите почту по ссылке из письма. Также можно выбрать «Без пароля».';
    if (/signups? (?:are )?disabled/i.test(msg)) return 'Регистрация временно недоступна.';
    if (/error sending/i.test(msg)) return 'Не удалось отправить письмо. Попробуйте позже.';
    if (msg.includes('Invalid login credentials')) return 'Неверный email или пароль';
    if (msg.includes('User already registered')) return 'Пользователь с таким email уже зарегистрирован';
    if (msg.includes('Password should be at least')) return 'Пароль должен содержать не менее 6 символов';
    if (msg.includes('rate limit')) return 'Слишком много попыток. Подождите пару минут';
    return msg;
}
