const API_BASE =
    window.location.protocol === 'file:' || (window.location.port && window.location.port !== '8000')
        ? 'http://localhost:8000/api/v1'
        : '/api/v1';

const MEDIA_BASE =
    window.location.protocol === 'file:' || (window.location.port && window.location.port !== '8000')
        ? 'http://localhost:8000'
        : '';

const DEFAULT_VK_LINK = 'https://vk.ru/tpunews';
const CATEGORY_DEFAULT_IMAGES = {
    study: '/assets/demo-books.svg',
    tech: '/assets/demo-tech.svg',
    dorm: '/assets/demo-dorm.svg',
    clothes: '/assets/demo-clothes.svg',
    sport: '/assets/demo-sport.svg',
    other: '/assets/demo-other.svg',
};

function getAdCover(ad) {
    if (ad.images && ad.images.length > 0 && ad.images[0].image_url) {
        return resolveImg(ad.images[0].image_url);
    }
    const slug = ad.category?.slug || 'other';
    return resolveImg(CATEGORY_DEFAULT_IMAGES[slug] || '/assets/demo-other.svg');
}

const PLACEHOLDER_IMG = `${MEDIA_BASE}/assets/demo-other.svg`;

// DOM-элементы каталога
const grid = document.getElementById('adsGrid');
const searchInput = document.getElementById('searchInput');
const categoryFilter = document.getElementById('categoryFilter');
const dormFilter = document.getElementById('dormFilter');
const dealTypeFilter = document.getElementById('dealTypeFilter');
const priceMinInput = document.getElementById('priceMin');
const priceMaxInput = document.getElementById('priceMax');
const sortSelect = document.getElementById('sortSelect');
const btnResetFilters = document.getElementById('btnResetFilters');
const resultsCount = document.getElementById('resultsCount');
const loadingSpinner = document.getElementById('loadingSpinner');
const networkError = document.getElementById('networkError');
const paginationWrapper = document.getElementById('paginationWrapper');
const paginationList = document.getElementById('paginationList');

// Модальные окна
const adDetailModal = new bootstrap.Modal(document.getElementById('adDetailModal'));
const createAdModal = new bootstrap.Modal(document.getElementById('createAdModal'));
const authModal = new bootstrap.Modal(document.getElementById('authModal'));
const cabinetModal = new bootstrap.Modal(document.getElementById('cabinetModal'));

// Авторизация / навигация
const btnOpenAuth = document.getElementById('btnOpenAuth');
const btnOpenCabinet = document.getElementById('btnOpenCabinet');
const btnLogout = document.getElementById('btnLogout');
const navUserName = document.getElementById('navUserName');
const btnOpenCreateAd = document.getElementById('btnOpenCreateAd');
const authError = document.getElementById('authError');

// Состояние приложения
let adsData = [];
let currentPage = 1;
const PAGE_SIZE = 8;
let currentUser = null;
let selectedFiles = [];
let searchDebounce = null;

// --- УТИЛИТЫ ---
function getToken() {
    return localStorage.getItem('pm_token');
}

function setSession(token, user) {
    localStorage.setItem('pm_token', token);
    currentUser = user;
    updateAuthUI();
}

function clearSession() {
    localStorage.removeItem('pm_token');
    currentUser = null;
    updateAuthUI();
}

function resolveImg(url) {
    if (!url) return PLACEHOLDER_IMG;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `${MEDIA_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

function showToast(message) {
    document.getElementById('appToastBody').innerHTML = `<i class="bi bi-check-circle-fill me-2"></i> ${escapeHtml(message)}`;
    const toast = new bootstrap.Toast(document.getElementById('appToast'), { delay: 3500 });
    toast.show();
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function getDealTypeName(type) {
    if (type === 'free') return 'Отдам даром';
    if (type === 'exchange') return 'Обмен';
    return 'Продажа';
}

function getDealBadgeClass(type) {
    if (type === 'free') return 'bg-success';
    if (type === 'exchange') return 'bg-info text-dark';
    return 'bg-tpu';
}

function formatPrice(ad) {
    if (ad.deal_type === 'free' || ad.price === 0 && ad.deal_type !== 'exchange') return 'Бесплатно';
    if (ad.deal_type === 'exchange') return 'Обмен';
    return ad.price.toLocaleString('ru-RU') + ' ₽';
}

// --- 1. АВТОРИЗАЦИЯ (ФТ-01) ---
function updateAuthUI() {
    if (currentUser) {
        btnOpenAuth.classList.add('d-none');
        btnOpenCabinet.classList.remove('d-none');
        btnLogout.classList.remove('d-none');
        navUserName.textContent = currentUser.name || currentUser.email;
    } else {
        btnOpenAuth.classList.remove('d-none');
        btnOpenCabinet.classList.add('d-none');
        btnLogout.classList.add('d-none');
    }
}

async function restoreSession() {
    const token = getToken();
    if (!token) {
        updateAuthUI();
        return;
    }
    try {
        const res = await fetch(`${API_BASE}/auth/me`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
            currentUser = await res.json();
        } else {
            clearSession();
        }
    } catch {
        // Оставляем состояние гостя при недоступности сервера
    }
    updateAuthUI();
}

btnOpenAuth.addEventListener('click', () => {
    authError.classList.add('d-none');
    authModal.show();
});

btnLogout.addEventListener('click', () => {
    clearSession();
    showToast('Вы вышли из аккаунта');
});

btnOpenCreateAd.addEventListener('click', () => {
    if (!currentUser) {
        authError.textContent = 'Войдите или зарегистрируйтесь, чтобы подать объявление.';
        authError.classList.remove('d-none');
        authModal.show();
        return;
    }
    const dormText = escapeHtml(currentUser.dormitory || 'Общежитие №12');
    const vkText = escapeHtml(currentUser.vk_link || DEFAULT_VK_LINK);
    document.getElementById('createAdProfileHint').innerHTML =
        `<i class="bi bi-person-check me-1 text-success"></i><b>Из профиля:</b> ${dormText} • ${vkText}`;
    document.getElementById('formError').classList.add('d-none');
    createAdModal.show();
});

document.getElementById('btnEditProfileFromCreate').addEventListener('click', () => {
    createAdModal.hide();
    openCabinetModal();
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    authError.classList.add('d-none');
    const payload = {
        email: document.getElementById('loginEmail').value.trim(),
        password: document.getElementById('loginPassword').value,
    };
    try {
        const res = await fetch(`${API_BASE}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Ошибка входа');
        setSession(data.access_token, data.user);
        authModal.hide();
        e.target.reset();
        showToast(`Добро пожаловать, ${data.user.name}!`);
    } catch (err) {
        authError.textContent = err.message;
        authError.classList.remove('d-none');
    }
});

document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    authError.classList.add('d-none');
    const payload = {
        name: document.getElementById('regName').value.trim(),
        email: document.getElementById('regEmail').value.trim(),
        password: document.getElementById('regPassword').value,
        vk_link: document.getElementById('regVk').value.trim(),
        dormitory: document.getElementById('regDorm').value,
    };
    try {
        const res = await fetch(`${API_BASE}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Ошибка регистрации');
        setSession(data.access_token, data.user);
        authModal.hide();
        e.target.reset();
        showToast('Аккаунт создан!');
    } catch (err) {
        authError.textContent = err.message;
        authError.classList.remove('d-none');
    }
});

// --- 2. ЗАГРУЗКА КАТАЛОГА, ФИЛЬТРЫ И ПАГИНАЦИЯ (ФТ-04, ФТ-06, ФТ-07, ФТ-08) ---
async function fetchAds(page = 1) {
    currentPage = page;
    grid.innerHTML = '';
    networkError.classList.add('d-none');
    loadingSpinner.classList.remove('d-none');

    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('page_size', String(PAGE_SIZE));
    params.set('sort', sortSelect.value);

    if (searchInput.value.trim()) params.set('search', searchInput.value.trim());
    if (categoryFilter.value !== 'all') params.set('category', categoryFilter.value);
    if (dormFilter.value !== 'all') params.set('dormitory', dormFilter.value);
    if (dealTypeFilter.value !== 'all') params.set('deal_type', dealTypeFilter.value);
    if (priceMinInput.value !== '') params.set('price_min', priceMinInput.value);
    if (priceMaxInput.value !== '') params.set('price_max', priceMaxInput.value);

    try {
        const response = await fetch(`${API_BASE}/ads?${params.toString()}`);
        if (!response.ok) throw new Error('Ошибка сервера');

        const data = await response.json();
        adsData = data.items || [];
        resultsCount.textContent = `Найдено объявлений: ${data.total}`;

        if (adsData.length === 0) {
            grid.innerHTML =
                '<div class="col-12 text-center text-muted my-5"><h4>По вашему запросу объявлений не найдено</h4><p>Попробуйте сбросить фильтры или разместите первое объявление!</p></div>';
            paginationWrapper.classList.add('d-none');
        } else {
            renderAds(adsData);
            renderPagination(data.page, data.pages);
        }
    } catch (error) {
        console.error('Ошибка загрузки:', error);
        networkError.classList.remove('d-none');
        resultsCount.textContent = 'Ошибка загрузки каталога';
    } finally {
        loadingSpinner.classList.add('d-none');
    }
}

function renderAds(ads) {
    grid.innerHTML = '';
    ads.forEach((ad) => {
        const cover = getAdCover(ad);
        const photoCountBadge =
            ad.images && ad.images.length > 1
                ? `<span class="photo-count-badge"><i class="bi bi-camera me-1"></i>${ad.images.length}</span>`
                : '';
        const condBadge = ad.condition === 'new'
            ? '<span class="badge bg-tpu">Новое</span>'
            : '<span class="badge bg-warning text-dark">Б/У</span>';
        const dealBadge = `<span class="badge ${getDealBadgeClass(ad.deal_type)}">${getDealTypeName(ad.deal_type)}</span>`;

        const cardHTML = `
            <div class="col">
                <div class="card h-100 shadow-sm ad-card" data-id="${ad.id}">
                    <div class="card-img-wrapper">
                        <img src="${cover}" class="card-img-top" alt="${escapeHtml(ad.title)}">
                        ${photoCountBadge}
                    </div>
                    <div class="card-body d-flex flex-column">
                        <div class="d-flex gap-1 mb-2 flex-wrap">
                            ${dealBadge}
                            ${condBadge}
                        </div>
                        <h5 class="card-title">${escapeHtml(ad.title)}</h5>
                        <p class="card-text fw-bold fs-5 mb-1" style="color: var(--tpu-green);">${formatPrice(ad)}</p>
                        <p class="card-text text-muted small mb-1">${escapeHtml(ad.category?.name || 'Другое')}</p>
                        <p class="card-text text-muted small mb-3"><i class="bi bi-geo-alt me-1"></i>${escapeHtml(ad.dormitory || 'Кампус ТПУ')}</p>
                        <button class="btn btn-tpu mt-auto w-100">Подробнее</button>
                    </div>
                </div>
            </div>
        `;
        grid.insertAdjacentHTML('beforeend', cardHTML);
    });
}

function renderPagination(page, pages) {
    if (pages <= 1) {
        paginationWrapper.classList.add('d-none');
        return;
    }
    paginationWrapper.classList.remove('d-none');
    paginationList.innerHTML = '';

    const prevDisabled = page <= 1 ? 'disabled' : '';
    paginationList.insertAdjacentHTML(
        'beforeend',
        `<li class="page-item ${prevDisabled}"><button class="page-link" data-page="${page - 1}">Назад</button></li>`
    );

    for (let i = 1; i <= pages; i++) {
        const active = i === page ? 'active' : '';
        paginationList.insertAdjacentHTML(
            'beforeend',
            `<li class="page-item ${active}"><button class="page-link" data-page="${i}">${i}</button></li>`
        );
    }

    const nextDisabled = page >= pages ? 'disabled' : '';
    paginationList.insertAdjacentHTML(
        'beforeend',
        `<li class="page-item ${nextDisabled}"><button class="page-link" data-page="${page + 1}">Вперёд</button></li>`
    );
}

paginationList.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-page]');
    if (!btn || btn.parentElement.classList.contains('disabled')) return;
    fetchAds(Number(btn.dataset.page));
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

function triggerFilter() {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => fetchAds(1), 250);
}

searchInput.addEventListener('input', triggerFilter);
priceMinInput.addEventListener('input', triggerFilter);
priceMaxInput.addEventListener('input', triggerFilter);
categoryFilter.addEventListener('change', () => fetchAds(1));
dormFilter.addEventListener('change', () => fetchAds(1));
dealTypeFilter.addEventListener('change', () => fetchAds(1));
sortSelect.addEventListener('change', () => fetchAds(1));

btnResetFilters.addEventListener('click', () => {
    searchInput.value = '';
    categoryFilter.value = 'all';
    dormFilter.value = 'all';
    dealTypeFilter.value = 'all';
    priceMinInput.value = '';
    priceMaxInput.value = '';
    sortSelect.value = 'newest';
    fetchAds(1);
});

// --- 3. ДЕТАЛЬНАЯ КАРТОЧКА С ГАЛЕРЕЕЙ (ФТ-05) ---
grid.addEventListener('click', (event) => {
    const card = event.target.closest('.ad-card');
    if (!card) return;
    const adId = Number(card.dataset.id);
    const ad = adsData.find((item) => item.id === adId);
    if (!ad) return;
    openDetailModal(ad);
});

function openDetailModal(ad) {
    document.getElementById('detailTitle').textContent = ad.title;
    document.getElementById('detailPrice').textContent = formatPrice(ad);
    const dateStr = ad.created_at ? new Date(ad.created_at).toLocaleDateString('ru-RU') : 'Недавно';
    const ownerName = ad.owner?.name || 'Студент ТПУ';
    document.getElementById('detailMeta').textContent = `Продавец: ${ownerName} • Опубликовано: ${dateStr}`;
    document.getElementById('detailDescription').textContent = ad.description || 'Описание отсутствует.';
    document.getElementById('detailCategoryBadge').textContent = ad.category?.name || 'Другое';
    document.getElementById('detailDormBadge').innerHTML = `<i class="bi bi-geo-alt me-1"></i>${escapeHtml(ad.dormitory || 'Кампус ТПУ')}`;

    const dealBadge = document.getElementById('detailDealBadge');
    dealBadge.textContent = getDealTypeName(ad.deal_type);
    dealBadge.className = `badge ${getDealBadgeClass(ad.deal_type)}`;

    const condBadge = document.getElementById('detailConditionBadge');
    condBadge.textContent = ad.condition === 'new' ? 'Новое' : 'Б/У';
    condBadge.className = ad.condition === 'new' ? 'badge bg-tpu' : 'badge bg-warning text-dark';

    const vkLink = ad.vk_link || ad.owner?.vk_link || DEFAULT_VK_LINK;
    document.getElementById('detailVkLink').href = vkLink;

    // Построение галереи фото
    const images = ad.images && ad.images.length > 0 ? ad.images.map((i) => resolveImg(i.image_url)) : [getAdCover(ad)];
    const carouselInner = document.getElementById('detailCarouselInner');
    const thumbsEl = document.getElementById('detailThumbs');
    const prevBtn = document.getElementById('detailPrevBtn');
    const nextBtn = document.getElementById('detailNextBtn');

    carouselInner.innerHTML = images
        .map(
            (src, idx) => `
            <div class="carousel-item ${idx === 0 ? 'active' : ''}">
                <img src="${src}" class="d-block w-100 detail-carousel-img" alt="Фото ${idx + 1}">
            </div>
        `
        )
        .join('');

    if (images.length > 1) {
        prevBtn.classList.remove('d-none');
        nextBtn.classList.remove('d-none');
        thumbsEl.innerHTML = images
            .map(
                (src, idx) =>
                    `<img src="${src}" class="detail-thumb ${idx === 0 ? 'active' : ''}" data-slide="${idx}" alt="Миниатюра ${idx + 1}">`
            )
            .join('');
    } else {
        prevBtn.classList.add('d-none');
        nextBtn.classList.add('d-none');
        thumbsEl.innerHTML = '';
    }

    adDetailModal.show();
}

document.getElementById('detailThumbs').addEventListener('click', (e) => {
    const thumb = e.target.closest('.detail-thumb');
    if (!thumb) return;
    const idx = Number(thumb.dataset.slide);
    const carousel = bootstrap.Carousel.getOrCreateInstance(document.getElementById('detailCarousel'));
    carousel.to(idx);
    document.querySelectorAll('.detail-thumb').forEach((el) => el.classList.remove('active'));
    thumb.classList.add('active');
});

// --- 4. АВТООПРЕДЕЛЕНИЕ ТИПА СДЕЛКИ (ФТ-11) И ПРЕДПРОСМОТР ФОТО (ФТ-03) ---
const adDealTypeEl = document.getElementById('adDealType');
const adPriceEl = document.getElementById('adPrice');

adDealTypeEl.addEventListener('change', () => {
    if (adDealTypeEl.value === 'free' || adDealTypeEl.value === 'exchange') {
        adPriceEl.value = 0;
        adPriceEl.readOnly = true;
    } else {
        adPriceEl.readOnly = false;
    }
});

adPriceEl.addEventListener('input', () => {
    const val = Number(adPriceEl.value);
    if (adDealTypeEl.value === 'sale' && val === 0 && adPriceEl.value !== '') {
        adDealTypeEl.value = 'free';
    } else if (adDealTypeEl.value === 'free' && val > 0) {
        adDealTypeEl.value = 'sale';
    }
});

const adPhotosInput = document.getElementById('adPhotos');
const photoPreviewContainer = document.getElementById('photoPreviewContainer');
const photoCounter = document.getElementById('photoCounter');

function renderPhotoPreviews() {
    photoPreviewContainer.innerHTML = '';
    photoCounter.textContent = `Выбрано ${selectedFiles.length} из 5 фото (JPG, PNG, WEBP до 5 МБ)`;
    selectedFiles.forEach((file, idx) => {
        const objectUrl = URL.createObjectURL(file);
        const div = document.createElement('div');
        div.className = 'photo-preview-item';
        div.innerHTML = `
            <img src="${objectUrl}" alt="Превью ${idx + 1}">
            <button type="button" class="photo-preview-remove" data-index="${idx}" title="Удалить">&times;</button>
        `;
        photoPreviewContainer.appendChild(div);
    });
}

adPhotosInput.addEventListener('change', (e) => {
    const incoming = Array.from(e.target.files || []);
    for (const file of incoming) {
        if (selectedFiles.length >= 5) break;
        selectedFiles.push(file);
    }
    adPhotosInput.value = '';
    renderPhotoPreviews();
});

photoPreviewContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('.photo-preview-remove');
    if (!btn) return;
    selectedFiles.splice(Number(btn.dataset.index), 1);
    renderPhotoPreviews();
});

// --- 5. ОТПРАВКА ФОРМЫ СОЗДАНИЯ (ФТ-02, ФТ-03) ---
const createAdForm = document.getElementById('createAdForm');
const formError = document.getElementById('formError');

createAdForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    formError.classList.add('d-none');

    if (!createAdForm.checkValidity()) {
        createAdForm.classList.add('was-validated');
        return;
    }

    const token = getToken();
    if (!token) {
        createAdModal.hide();
        authModal.show();
        return;
    }

    const submitBtn = document.querySelector('button[form="createAdForm"]');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Публикация...';

    try {
        // 1) Сначала загружаем выбранные фотографии, если они есть
        let imageUrls = [];
        if (selectedFiles.length > 0) {
            const formData = new FormData();
            selectedFiles.forEach((file) => formData.append('files', file));
            const uploadRes = await fetch(`${API_BASE}/uploads`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });
            const uploadData = await uploadRes.json();
            if (!uploadRes.ok) throw new Error(uploadData.detail || 'Ошибка загрузки фотографий');
            imageUrls = uploadData.urls || [];
        }

        // 2) Создаём объявление (общежитие и ВК автоматически берутся из профиля)
        const payload = {
            title: document.getElementById('adTitle').value.trim(),
            category: document.getElementById('adCategory').value,
            dormitory: currentUser?.dormitory || '',
            deal_type: adDealTypeEl.value,
            condition: document.getElementById('adCondition').value,
            price: Number(adPriceEl.value || 0),
            vk_link: currentUser?.vk_link || DEFAULT_VK_LINK,
            description: document.getElementById('adDescription').value.trim(),
            image_urls: imageUrls,
        };

        const response = await fetch(`${API_BASE}/ads`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
        });
        const respData = await response.json();
        if (response.status !== 201) {
            throw new Error(respData.detail || 'Ошибка сохранения объявления');
        }

        createAdModal.hide();
        createAdForm.reset();
        createAdForm.classList.remove('was-validated');
        adPriceEl.readOnly = false;
        selectedFiles = [];
        renderPhotoPreviews();

        showToast('Объявление успешно опубликовано!');
        fetchAds(1);
    } catch (err) {
        formError.textContent = err.message;
        formError.classList.remove('d-none');
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Опубликовать';
    }
});

// --- 6. ЛИЧНЫЙ КАБИНЕТ (ФТ-09) ---
function openCabinetModal() {
    if (!currentUser) return;
    document.getElementById('cabinetUserName').textContent = currentUser.name || 'Студент ТПУ';
    document.getElementById('cabinetUserEmail').textContent = currentUser.email || '';
    document.getElementById('profileDormitory').value = currentUser.dormitory || 'Общежитие №12';
    document.getElementById('profileVk').value = currentUser.vk_link || DEFAULT_VK_LINK;
    document.getElementById('profileError').classList.add('d-none');
    cabinetModal.show();
    loadMyAds();
}

btnOpenCabinet.addEventListener('click', openCabinetModal);

document.getElementById('profileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('profileError');
    errBox.classList.add('d-none');
    const saveBtn = document.getElementById('btnSaveProfile');
    saveBtn.disabled = true;
    saveBtn.textContent = '...';

    try {
        const res = await fetch(`${API_BASE}/auth/me`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${getToken()}`,
            },
            body: JSON.stringify({
                dormitory: document.getElementById('profileDormitory').value,
                vk_link: document.getElementById('profileVk').value.trim(),
            }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Не удалось сохранить данные профиля');

        currentUser = data;
        updateAuthUI();
        showToast('Профиль обновлён!');
        loadMyAds();
        fetchAds(currentPage);
    } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('d-none');
    } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Сохранить';
    }
});

async function loadMyAds() {
    const container = document.getElementById('myAdsList');
    container.innerHTML = '<div class="text-center py-4"><div class="spinner-border text-success"></div></div>';

    try {
        const res = await fetch(`${API_BASE}/ads/my`, {
            headers: { Authorization: `Bearer ${getToken()}` },
        });
        if (!res.ok) throw new Error('Не удалось загрузить ваши объявления');
        const myAds = await res.json();

        if (myAds.length === 0) {
            container.innerHTML =
                '<div class="text-center text-muted py-4">У вас пока нет объявлений. Нажмите «Подать объявление», чтобы создать первое!</div>';
            return;
        }

        container.innerHTML = myAds
            .map((ad) => {
                const cover = getAdCover(ad);
                const statusBadge = ad.is_active
                    ? '<span class="badge bg-tpu flex-shrink-0">Активно</span>'
                    : '<span class="badge bg-secondary flex-shrink-0">Снято</span>';
                const toggleLabel = ad.is_active ? 'Снять с публикации' : 'Вернуть в каталог';
                return `
                    <div class="cabinet-ad-card">
                        <img src="${cover}" class="cabinet-ad-thumb" alt="">
                        <div class="cabinet-ad-info">
                            <div class="d-flex align-items-center gap-2 mb-1">
                                ${statusBadge}
                                <span class="cabinet-ad-title" title="${escapeHtml(ad.title)}">${escapeHtml(ad.title)}</span>
                            </div>
                            <div class="small text-secondary text-truncate">${formatPrice(ad)} • ${escapeHtml(ad.dormitory || 'Кампус ТПУ')}</div>
                        </div>
                        <div class="cabinet-ad-actions">
                            <button class="btn btn-sm btn-outline-secondary btn-toggle-ad" data-id="${ad.id}" data-active="${ad.is_active}">
                                ${toggleLabel}
                            </button>
                            <button class="btn btn-sm btn-outline-danger btn-delete-ad" data-id="${ad.id}">
                                <i class="bi bi-trash"></i> Удалить
                            </button>
                        </div>
                    </div>
                `;
            })
            .join('');
    } catch (err) {
        container.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
}

document.getElementById('myAdsList').addEventListener('click', async (e) => {
    const toggleBtn = e.target.closest('.btn-toggle-ad');
    const deleteBtn = e.target.closest('.btn-delete-ad');
    const token = getToken();

    if (toggleBtn) {
        const adId = toggleBtn.dataset.id;
        const currentlyActive = toggleBtn.dataset.active === 'true';
        const res = await fetch(`${API_BASE}/ads/${adId}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ is_active: !currentlyActive }),
        });
        if (res.ok) {
            showToast(currentlyActive ? 'Объявление снято с публикации' : 'Объявление возвращено в каталог');
            loadMyAds();
            fetchAds(currentPage);
        }
    }

    if (deleteBtn) {
        const adId = deleteBtn.dataset.id;
        if (!confirm('Удалить это объявление навсегда?')) return;
        const res = await fetch(`${API_BASE}/ads/${adId}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
            showToast('Объявление удалено');
            loadMyAds();
            fetchAds(currentPage);
        }
    }
});

// Инициализация при старте
document.addEventListener('DOMContentLoaded', async () => {
    await restoreSession();
    await fetchAds(1);
});
