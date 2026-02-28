// Add an event listener to run code after DOM is fully loaded
document.addEventListener('DOMContentLoaded', () => {

    // --- State Management ---
    let wishlist = JSON.parse(localStorage.getItem('wishlist')) || [];
    let budget = JSON.parse(localStorage.getItem('budget')) || 0;
    let subscriptions = JSON.parse(localStorage.getItem('subscriptions')) || [];
    let isLightMode = localStorage.getItem('theme') === 'light';
    let expenseChartInstance = null; // Chart.js instance (Donut)
    let monthlyChartInstance = null; // Chart.js instance (Bar)
    let currentCurrency = localStorage.getItem('currency') || 'INR';

    // Apply Theme on Load
    if (isLightMode) document.documentElement.setAttribute('data-theme', 'light');

    // Register Service Worker for PWA
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js')
                .then(reg => console.log('ServiceWorker registered:', reg.scope))
                .catch(err => console.log('ServiceWorker registration failed:', err));
        });
    }

    // --- DOM Elements ---
    const itemForm = document.getElementById('item-form');
    const itemNameInput = document.getElementById('item-name');
    const itemPriceInput = document.getElementById('item-price');
    const itemPriorityInput = document.getElementById('item-priority');
    const itemCategoryInput = document.getElementById('item-category');
    const itemUrlInput = document.getElementById('item-url');
    const itemImageInput = document.getElementById('item-image');
    const itemDateInput = document.getElementById('item-date');
    const wishlistGrid = document.getElementById('wishlist-grid');

    // Stats, Budget & Widgets
    const totalCostEl = document.getElementById('total-cost');
    const totalItemsEl = document.getElementById('total-items');
    const budgetValueEl = document.getElementById('budget-value');
    const setBudgetBtn = document.getElementById('set-budget-btn');
    const budgetProgress = document.getElementById('budget-progress');
    const topCategoryWidget = document.getElementById('top-category-widget');
    const priciestItemWidget = document.getElementById('priciest-item-widget');

    // Navigation & Views
    const navBtns = document.querySelectorAll('.nav-btn[data-view]');
    const appViews = document.querySelectorAll('.app-view');
    const searchInput = document.getElementById('search-input');
    const themeToggleBtn = document.getElementById('theme-toggle');

    // Subscriptions
    const subForm = document.getElementById('sub-form');
    const subNameInput = document.getElementById('sub-name');
    const subCostInput = document.getElementById('sub-cost');
    const subsGrid = document.getElementById('subs-grid');
    const monthlyBurnValue = document.getElementById('monthly-burn-value');

    // Filters & Sorting
    const filterBtns = document.querySelectorAll('.filter-btn');
    const sortSelect = document.getElementById('sort-items');

    // Modal
    const editModal = document.getElementById('edit-modal');
    const closeModalBtn = document.getElementById('close-modal');
    const editForm = document.getElementById('edit-form');
    const editIdInput = document.getElementById('edit-id');
    const editNameInput = document.getElementById('edit-name');
    const editPriceInput = document.getElementById('edit-price');
    const editPriorityInput = document.getElementById('edit-priority');
    const editCategoryInput = document.getElementById('edit-category');
    const editUrlInput = document.getElementById('edit-url');
    const editDateInput = document.getElementById('edit-date');

    // Settings
    const exportCsvBtn = document.getElementById('export-csv-btn');
    const exportJsonBtn = document.getElementById('export-json-btn');
    const importFile = document.getElementById('import-file');
    const importBtn = document.getElementById('import-btn');
    const clearDataBtn = document.getElementById('clear-data-btn');
    const currencySelector = document.getElementById('currency-selector');

    // God Mode AI Elements
    const voiceBtn = document.getElementById('voice-btn');
    const voiceStatus = document.getElementById('voice-status');

    // Toast Container
    const toastContainer = document.getElementById('toast-container');

    // Initial Settings values
    currencySelector.value = currentCurrency;

    // Initialize Drag and Drop (SortableJS)
    const initSortable = () => {
        if (typeof Sortable !== 'undefined') {
            Sortable.create(wishlistGrid, {
                animation: 150,
                ghostClass: 'sortable-ghost',
                dragClass: 'sortable-drag',
                delay: navigator.maxTouchPoints > 0 ? 200 : 0, // delay on mobile to allow scrolling
                delayOnTouchOnly: true,
                onEnd: function (evt) {
                    const activeFilter = document.querySelector('.filter-btn.active').dataset.filter;
                    const sortMode = sortSelect.value;
                    const searchQuery = searchInput.value.trim();

                    // Only allow saving order if viewing the default unfiltered list
                    if (activeFilter === 'all' && sortMode === 'date-new' && searchQuery === '') {
                        const itemEls = Array.from(wishlistGrid.children);
                        const newWishlistOrder = [];

                        // Reconstruct array based on DOM order (for unpurchased items)
                        itemEls.forEach(el => {
                            const id = el.dataset.id;
                            if (id) {
                                const found = wishlist.find(i => i.id === id);
                                if (found) newWishlistOrder.push(found);
                            }
                        });

                        // Append purchased items back to the end
                        const purchasedItems = wishlist.filter(i => i.purchased);
                        wishlist = [...newWishlistOrder, ...purchasedItems];
                        saveData();
                    }
                },
            });
        }
    };

    // --- Initial Render ---
    updateBudgetDisplay();
    renderWishlist();
    renderSubscriptions();
    initSortable();

    // --- Event Listeners ---

    // Theme Toggle
    themeToggleBtn.addEventListener('click', () => {
        isLightMode = !isLightMode;
        if (isLightMode) {
            document.documentElement.setAttribute('data-theme', 'light');
            localStorage.setItem('theme', 'light');
        } else {
            document.documentElement.removeAttribute('data-theme');
            localStorage.setItem('theme', 'dark');
        }
    });

    // Navigation
    navBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            // Update active btn
            navBtns.forEach(b => b.classList.remove('active'));
            e.currentTarget.classList.add('active');

            // Show corresponding view
            const viewId = `view-${e.currentTarget.dataset.view}`;
            appViews.forEach(view => view.classList.remove('active-view'));
            document.getElementById(viewId).classList.add('active-view');

            // Render Chart if Analytics tab
            if (viewId === 'view-analytics') {
                renderAnalyticsChart();
            }
        });
    });

    itemForm.addEventListener('submit', handleAddItem);

    filterBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            filterBtns.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            renderWishlist(e.target.dataset.filter);
        });
    });

    sortSelect.addEventListener('change', () => {
        const activeFilter = document.querySelector('.filter-btn.active').dataset.filter;
        renderWishlist(activeFilter);
    });

    searchInput.addEventListener('input', () => {
        const activeFilter = document.querySelector('.filter-btn.active').dataset.filter;
        renderWishlist(activeFilter, searchInput.value);
    });

    setBudgetBtn.addEventListener('click', () => {
        const newBudgetStr = prompt("Enter your new budget goal (₹):", budget > 0 ? budget : "");
        if (newBudgetStr !== null && newBudgetStr.trim() !== '') {
            const newBudget = parseFloat(newBudgetStr);
            if (!isNaN(newBudget) && newBudget >= 0) {
                budget = newBudget;
                localStorage.setItem('budget', JSON.stringify(budget));
                updateBudgetDisplay();
                renderWishlist();
                showToast("Budget updated successfully!", "success");
            } else {
                showToast("Please enter a valid numeric amount.", "error");
            }
        }
    });

    // Subscriptions
    subForm.addEventListener('submit', handleAddSubscription);

    closeModalBtn.addEventListener('click', () => {
        editModal.classList.remove('active');
    });

    editForm.addEventListener('submit', handleEditItem);
    editModal.addEventListener('click', (e) => {
        if (e.target === editModal) editModal.classList.remove('active');
    });

    // Settings Listeners
    exportCsvBtn.addEventListener('click', exportToCSV);
    exportJsonBtn.addEventListener('click', exportToJSON);
    importBtn.addEventListener('click', importData);
    clearDataBtn.addEventListener('click', clearAllData);
    currencySelector.addEventListener('change', (e) => {
        currentCurrency = e.target.value;
        localStorage.setItem('currency', currentCurrency);
        updateBudgetDisplay();
        renderWishlist(document.querySelector('.filter-btn.active').dataset.filter);
        renderSubscriptions();
        showToast(`Currency changed to ${currentCurrency}`, "info");
    });

    // --- God Mode: Native AI Speech Synthesis & Recognition ---

    // 1. Speech Synthesis (The App Talks Back)
    const speak = (text) => {
        if ('speechSynthesis' in window) {
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = 1.1;
            utterance.pitch = 1;
            speechSynthesis.speak(utterance);
        }
    };

    // 2. Speech Recognition (Jarvis Mode)
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        const recognition = new SpeechRecognition();

        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';

        recognition.onstart = function () {
            if (voiceBtn) voiceBtn.classList.add('listening');
            if (voiceStatus) voiceStatus.style.display = 'block';
        };

        recognition.onresult = function (event) {
            const transcript = event.results[0][0].transcript.toLowerCase();
            console.log("Heard:", transcript);

            // Basic NLP Parsing: "add [item] for [price] dollars"
            let match = transcript.match(/add (.*?) for (\d+)/i);
            if (match) {
                const spokenName = match[1].trim();
                const spokenPrice = parseFloat(match[2]);

                const newItem = {
                    id: Date.now().toString(),
                    name: spokenName.charAt(0).toUpperCase() + spokenName.slice(1),
                    price: spokenPrice,
                    priority: 'nice',
                    category: 'other',
                    url: '',
                    targetDate: null,
                    imageUrl: '',
                    addedAt: new Date().toISOString(),
                    purchased: false,
                    purchasedAt: null
                };

                wishlist.push(newItem);
                saveData();
                renderWishlist('all');

                const successMsg = `I have added ${newItem.name} to your wishlist for ${spokenPrice} ${currentCurrency === 'INR' ? 'rupees' : 'dollars'}.`;
                showToast("Voice Command Accepted! 🎙️", "success");
                speak(successMsg);

            } else {
                showToast("Couldn't understand. Format: 'Add [item] for [price]'", "error");
                speak("I didn't quite catch that. Please say add item for price.");
            }
        };

        recognition.onerror = function (event) {
            showToast("Voice Recognition Error.", "error");
        };

        recognition.onend = function () {
            if (voiceBtn) voiceBtn.classList.remove('listening');
            if (voiceStatus) voiceStatus.style.display = 'none';
        };

        if (voiceBtn) {
            voiceBtn.addEventListener('click', () => {
                recognition.start();
            });
        }
    }

    // --- Core Functions ---

    async function handleAddItem(e) {
        e.preventDefault();

        const file = itemImageInput.files[0];
        let imageUrl = '';
        if (file) {
            try {
                imageUrl = await readFileAsDataURL(file);
            } catch (error) {
                console.error("Error reading file:", error);
                showToast("Could not load image.", "error");
                return;
            }
        }

        const newItem = {
            id: Date.now().toString(),
            name: itemNameInput.value.trim(),
            price: parseFloat(itemPriceInput.value),
            priority: itemPriorityInput.value,
            category: itemCategoryInput.value,
            url: itemUrlInput.value.trim(),
            targetDate: itemDateInput.value || null, // Mythic target date
            imageUrl: imageUrl,
            addedAt: new Date().toISOString(),
            purchased: false,
            purchasedAt: null
        };

        wishlist.push(newItem);

        if (saveData()) {
            const activeFilter = document.querySelector('.filter-btn.active').dataset.filter;
            renderWishlist(activeFilter);
            itemForm.reset();
            showToast("Item added! 🎉", "success");
        } else {
            wishlist.pop();
            showToast("Storage limit exceeded! Image may be too large.", "error");
        }
    }

    function handleEditItem(e) {
        e.preventDefault();
        const id = editIdInput.value;
        const index = wishlist.findIndex(item => item.id === id);

        if (index > -1) {
            wishlist[index].name = editNameInput.value.trim();
            wishlist[index].price = parseFloat(editPriceInput.value);
            wishlist[index].priority = editPriorityInput.value;
            wishlist[index].category = editCategoryInput.value;
            wishlist[index].url = editUrlInput.value.trim();
            wishlist[index].targetDate = editDateInput.value || null;

            saveData();
            const activeFilter = document.querySelector('.filter-btn.active').dataset.filter;
            renderWishlist(activeFilter);
            editModal.classList.remove('active');
            showToast("Item updated! ✏️", "info");
        }
    }

    function readFileAsDataURL(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(file);
        });
    }

    // Attach to window for inline onclick
    window.deleteItem = function (id) {
        wishlist = wishlist.filter(item => item.id !== id);
        saveData();
        const activeFilter = document.querySelector('.filter-btn.active').dataset.filter;
        renderWishlist(activeFilter);
        showToast("Item removed 🗑️", "error");
    };

    window.markPurchased = function (id) {
        const item = wishlist.find(i => i.id === id);
        if (item) {
            item.purchased = !item.purchased;
            saveData();
            const activeFilter = document.querySelector('.filter-btn.active').dataset.filter;
            renderWishlist(activeFilter);

            if (item.purchased) {
                // God Mode: App talks back!
                speak(`Congratulations on purchasing the ${item.name}!`);

                // Confetti Celebration! 🎉
                if (typeof confetti === 'function') {
                    confetti({
                        particleCount: 150,
                        spread: 70,
                        origin: { y: 0.6 },
                        colors: ['#2ed573', '#1e90ff', '#ff4757', '#ffa502', '#8a2be2']
                    });
                }
                showToast("Marked as purchased! Legend! 🎉", "success");
            } else {
                showToast("Moved back to wishlist.", "info");
            }
        }
    };

    window.openEditModal = function (id) {
        const item = wishlist.find(i => i.id === id);
        if (item) {
            editIdInput.value = item.id;
            editNameInput.value = item.name;
            editPriceInput.value = item.price;
            editPriorityInput.value = item.priority;
            editCategoryInput.value = item.category || 'other';
            editUrlInput.value = item.url;
            editDateInput.value = item.targetDate || '';
            editModal.classList.add('active');
        }
    };

    function renderWishlist(filter = 'all', searchQuery = '') {
        wishlistGrid.innerHTML = '';

        // 1. Filter Tab
        let itemsToRender = wishlist;
        if (filter === 'purchased') {
            itemsToRender = wishlist.filter(item => item.purchased);
        } else {
            itemsToRender = wishlist.filter(item => !item.purchased);
            if (filter !== 'all') {
                // Now supports Category filtering from main tabs
                itemsToRender = itemsToRender.filter(item => item.category === filter || item.priority === filter);
            }
        }

        // 2. Search Box
        if (searchQuery.trim() !== '') {
            itemsToRender = itemsToRender.filter(item =>
                item.name.toLowerCase().includes(searchQuery.toLowerCase())
            );
        }

        // 3. Sort Dropdown
        const sortMode = sortSelect.value;
        itemsToRender.sort((a, b) => {
            if (sortMode === 'price-low') return a.price - b.price;
            if (sortMode === 'price-high') return b.price - a.price;
            if (sortMode === 'date-new') return new Date(b.addedAt) - new Date(a.addedAt);
            return 0;
        });

        // 4. Render
        if (itemsToRender.length === 0) {
            wishlistGrid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; color: #888; padding: 2rem;">
                    <ion-icon name="${filter === 'purchased' ? 'bag-check-outline' : 'search-outline'}" 
                              style="font-size: 3rem; opacity: 0.5; margin-bottom: 1rem;"></ion-icon>
                    <p>No items found. Try changing your filters or searching!</p>
                </div>
            `;
        } else {
            itemsToRender.forEach(item => {
                wishlistGrid.appendChild(createItemCard(item));
            });
        }

        updateStats(itemsToRender);

        // God Mode: Initialize 3D Physics engine on all rendered cards
        if (typeof VanillaTilt !== 'undefined') {
            VanillaTilt.init(document.querySelectorAll(".item-card"), {
                max: 15,
                speed: 400,
                glare: true,
                "max-glare": 0.2,
                scale: 1.02
            });
        }
    }

    // Dynamic Currency Formatter
    function formatCurrency(amount) {
        const localeMap = {
            'INR': 'en-IN',
            'USD': 'en-US',
            'EUR': 'de-DE', // typical euro formatting
            'GBP': 'en-GB',
            'JPY': 'ja-JP'
        };
        const loc = localeMap[currentCurrency] || 'en-IN';
        return new Intl.NumberFormat(loc, {
            style: 'currency', currency: currentCurrency, maximumFractionDigits: 0
        }).format(amount);
    }

    function createItemCard(item) {
        const div = document.createElement('div');
        div.className = `item-card ${item.purchased ? 'purchased-card' : ''}`;
        div.dataset.id = item.id; // required for Sortable JS

        const formattedPrice = formatCurrency(item.price);

        let badgeClass = ''; let badgeText = '';
        if (item.priority === 'must-have') { badgeClass = 'badge-must-have'; badgeText = 'Must Have 🚨'; }
        if (item.priority === 'nice') { badgeClass = 'badge-nice'; badgeText = 'Nice to Have 💭'; }
        if (item.priority === 'wait') { badgeClass = 'badge-wait'; badgeText = 'Wait for Sale 📉'; }

        // Savings Goal Calculator Widget
        let savingsWidget = '';
        if (item.targetDate && !item.purchased) {
            const targetDate = new Date(item.targetDate);
            const now = new Date();
            const monthsDiff = (targetDate.getFullYear() - now.getFullYear()) * 12 + targetDate.getMonth() - now.getMonth();

            if (monthsDiff > 0) {
                const perMonth = formatCurrency(item.price / monthsDiff);
                savingsWidget = `<div class="savings-goal" title="Save ${perMonth} per month to reach goal"><ion-icon name="calendar-outline"></ion-icon> Save ${perMonth}/mo</div>`;
            } else {
                savingsWidget = `<div class="savings-goal" style="color: #ff4757; border-color: rgba(255,71,87,0.3);"><ion-icon name="alert-circle-outline"></ion-icon> Goal Due!</div>`;
            }
        }

        // Category Badge
        const catMap = { 'tech': 'Tech 💻', 'clothing': 'Fashion 👕', 'gaming': 'Gaming 🎮', 'home': 'Home 🏠', 'other': 'Other 📦' };
        const catBadge = item.category ? `<div style="font-size:0.75rem; color:var(--text-dim); margin-bottom:0.5rem;">${catMap[item.category] || 'Other'}</div>` : '';

        let imageHtml = item.imageUrl
            ? `<img src="${item.imageUrl}" alt="${item.name}" class="card-image" onerror="this.src=''; this.onerror=null; this.parentElement.innerHTML='<ion-icon name=\\'image-outline\\' class=\\'placeholder-icon\\'></ion-icon>'">`
            : `<ion-icon name="image-outline" class="placeholder-icon"></ion-icon>`;

        div.innerHTML = `
            <div class="card-image-container">
                ${imageHtml}
                ${!item.purchased ? `<div class="priority-badge ${badgeClass}">${badgeText}</div>` : '<div class="priority-badge" style="background: #2ed573; color: #fff;">Purchased</div>'}
            </div>
            <div class="card-content">
                ${catBadge}
                <h3 class="card-title" title="${item.name}">${item.name}</h3>
                <div class="card-price">${formattedPrice}</div>
                ${savingsWidget}
                <div class="card-actions">
                    ${!item.purchased ? `
                        <button class="action-btn btn-purchase" onclick="window.markPurchased('${item.id}')" title="Mark as Bought">
                            <ion-icon name="checkmark-circle-outline"></ion-icon>
                        </button>
                    ` : ''}
                    <a href="${item.url}" target="_blank" class="action-btn btn-buy" style="border: 1px solid rgba(255,255,255,0.2);">
                        <ion-icon name="open-outline"></ion-icon>
                    </a>
                    <button class="action-btn btn-edit" onclick="window.openEditModal('${item.id}')">
                        <ion-icon name="create-outline"></ion-icon>
                    </button>
                    <button class="action-btn btn-delete" onclick="window.deleteItem('${item.id}')">
                        <ion-icon name="trash-outline"></ion-icon>
                    </button>
                </div>
            </div>
        `;
        return div;
    }

    function updateStats(itemsArray) {
        totalItemsEl.textContent = itemsArray.length;
        // Total cost calculation only factors in UNPURCHASED items currently in view
        const total = itemsArray.reduce((sum, item) => sum + item.price, 0);

        totalCostEl.textContent = formatCurrency(total);

        // Update Budget Progress (calculate based on ALL unpurchased items)
        const allUnpurchased = wishlist.filter(i => !i.purchased);
        const totalPending = allUnpurchased.reduce((sum, i) => sum + i.price, 0);

        if (budget > 0) {
            let percentage = (totalPending / budget) * 100;
            if (percentage > 100) percentage = 100;

            budgetProgress.style.width = `${percentage}%`;
            budgetProgress.className = 'progress-bar';
            if (percentage >= 100) budgetProgress.classList.add('danger');
            else if (percentage >= 80) budgetProgress.classList.add('warning');
        } else {
            budgetProgress.style.width = '0%';
        }

        // Update Advanced Widgets
        updateWidgets(allUnpurchased);
    }

    function updateWidgets(unpurchasedItems) {
        if (!unpurchasedItems || unpurchasedItems.length === 0) {
            topCategoryWidget.textContent = "-";
            priciestItemWidget.textContent = "-";
            return;
        }

        // Top Category
        const catTotals = {};
        unpurchasedItems.forEach(item => {
            const cat = item.category || 'other';
            catTotals[cat] = (catTotals[cat] || 0) + item.price;
        });

        let topCat = '-';
        let maxSpend = 0;
        for (const [cat, sum] of Object.entries(catTotals)) {
            if (sum > maxSpend) { maxSpend = sum; topCat = cat; }
        }

        const catMap = { 'tech': 'Tech', 'clothing': 'Fashion', 'gaming': 'Gaming', 'home': 'Home', 'other': 'Other' };
        topCategoryWidget.textContent = topCat !== '-' ? catMap[topCat] || topCat : '-';

        // Priciest Item
        const sortedItems = [...unpurchasedItems].sort((a, b) => b.price - a.price);
        const priciest = sortedItems[0];
        if (priciest) {
            priciestItemWidget.innerHTML = `<span title="${priciest.name}">${priciest.name.substring(0, 10)}${priciest.name.length > 10 ? '..' : ''}</span>`;
        } else {
            priciestItemWidget.textContent = "-";
        }
    }

    function updateBudgetDisplay() {
        if (budget > 0) {
            budgetValueEl.textContent = formatCurrency(budget);
        } else {
            budgetValueEl.textContent = '∞';
        }
    }

    // --- Subscriptions Logic ---
    function handleAddSubscription(e) {
        e.preventDefault();
        const newSub = {
            id: Date.now().toString(),
            name: subNameInput.value.trim(),
            cost: parseFloat(subCostInput.value)
        };
        subscriptions.push(newSub);
        saveSubs();
        renderSubscriptions();
        subForm.reset();
        showToast("Subscription added!", "success");
    }

    window.deleteSubscription = function (id) {
        subscriptions = subscriptions.filter(s => s.id !== id);
        saveSubs();
        renderSubscriptions();
        showToast("Subscription removed.", "error");
    };

    function renderSubscriptions() {
        subsGrid.innerHTML = '';
        let totalBurn = 0;

        if (subscriptions.length === 0) {
            subsGrid.innerHTML = `
                <div style="grid-column: 1 / -1; text-align: center; color: var(--text-dim); padding: 2rem;">
                    <ion-icon name="sync-outline" style="font-size: 3rem; opacity: 0.5; margin-bottom: 1rem;"></ion-icon>
                    <p>No recurring subscriptions added yet. Tracking these separately keeps your budget clean!</p>
                </div>
            `;
        } else {
            subscriptions.forEach(sub => {
                totalBurn += sub.cost;
                const div = document.createElement('div');
                div.className = 'item-card';
                div.style.minHeight = 'auto';

                const formattedPrice = formatCurrency(sub.cost);

                div.innerHTML = `
                    <div class="card-content" style="flex-direction: row; justify-content: space-between; align-items: center; padding: 1.5rem;">
                        <div>
                            <h3 style="margin-bottom: 0.2rem; font-size: 1.2rem;">${sub.name}</h3>
                            <div style="color: #2ed573; font-weight: 700; font-size: 1.1rem;">${formattedPrice} <span style="font-size: 0.8rem; font-weight: normal; color: var(--text-dim);">/ mo</span></div>
                        </div>
                        <button class="action-btn btn-delete" onclick="window.deleteSubscription('${sub.id}')" style="flex: 0; padding: 10px; border-radius: 50%;">
                            <ion-icon name="trash"></ion-icon>
                        </button>
                    </div>
                `;
                subsGrid.appendChild(div);
            });
        }

        monthlyBurnValue.textContent = formatCurrency(totalBurn);

        // God Mode: EmailJS Budget Warning Notification
        // In a real app, you would configure the exact budget threshold. I will set it to 1000 dynamically for demo purposes.
        let dynamicThreshold = 1000;
        if (totalBurn > dynamicThreshold) {
            // Check if we already alerted this session to prevent spamming
            if (!sessionStorage.getItem('emailAlertSent')) {
                // Dummy EmailJS call. requires actual public key in the init string.
                if (typeof emailjs !== 'undefined') {
                    emailjs.init("YOUR_PUBLIC_KEY"); // Placeholder
                    // emailjs.send("service_id", "template_id", { message: "Burn rate exceeded 1000!" })
                    console.log("God Mode: Emailing User Warning. Simulated API Call because no public key.");
                    showToast("Email Notice: Subscription Burn Rate Exceeded!", "error");
                    sessionStorage.setItem('emailAlertSent', 'true');
                }
            }
        }
    }

    // --- Analytics (Chart.js) ---
    function renderAnalyticsChart() {
        const ctx = document.getElementById('expenseChart');
        if (!ctx) return;

        // Group data by Category (only unpurchased active planning)
        const unpurchased = wishlist.filter(item => !item.purchased);
        const catTotals = { tech: 0, clothing: 0, gaming: 0, home: 0, other: 0 };

        unpurchased.forEach(item => {
            if (catTotals[item.category] !== undefined) {
                catTotals[item.category] += item.price;
            } else {
                catTotals['other'] += item.price;
            }
        });

        const labels = ['Tech 💻', 'Fashion 👕', 'Gaming 🎮', 'Home 🏠', 'Other 📦'];
        const data = [catTotals.tech, catTotals.clothing, catTotals.gaming, catTotals.home, catTotals.other];
        const colors = ['#1e90ff', '#ff4757', '#8a2be2', '#ffa502', '#2ed573'];

        if (expenseChartInstance) { expenseChartInstance.destroy(); }

        expenseChartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels,
                datasets: [{
                    data: data,
                    backgroundColor: colors,
                    borderWidth: 0,
                    hoverOffset: 10
                }]
            },
            options: {
                plugins: {
                    legend: { position: 'bottom', labels: { color: '#fff' } }
                },
                cutout: '70%',
            }
        });

        // Update HTML Breakdown
        const breakdownEl = document.getElementById('category-breakdown');
        breakdownEl.innerHTML = '';
        let total = data.reduce((a, b) => a + b, 0);

        if (total === 0) {
            breakdownEl.innerHTML = '<p style="color: var(--text-dim);">No items to display yet.</p>';
        } else {
            labels.forEach((label, i) => {
                if (data[i] > 0) {
                    const perc = Math.round((data[i] / total) * 100);
                    const fp = formatCurrency(data[i]);
                    breakdownEl.innerHTML += `
                        <div class="cat-breakdown-item" style="border-left-color: ${colors[i]}">
                            <div>
                                <span style="font-weight: 600;">${label}</span>
                                <span style="color: var(--text-dim); margin-left: 10px;">${perc}%</span>
                            </div>
                            <span style="font-weight: 700;">${fp}</span>
                        </div>
                    `;
                }
            });
        }

        // Render second Time-Based Analytics Bar Chart
        renderTimeAnalyticsChart();
    }

    // --- Time-based Analytics (Monthly Bar Chart) ---
    function renderTimeAnalyticsChart() {
        const ctx2 = document.getElementById('monthlyChart');
        if (!ctx2) return;

        // Group purchased items by Month-Year
        const purchased = wishlist.filter(item => item.purchased && item.purchasedAt);
        const monthTotals = {};

        // Ensure at least the last 6 months are represented (even if 0) to look good
        const now = new Date();
        for (let i = 5; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const mStr = d.toLocaleString('default', { month: 'short' }) + ' ' + d.getFullYear();
            monthTotals[mStr] = 0;
        }

        purchased.forEach(item => {
            const d = new Date(item.purchasedAt);
            const mStr = d.toLocaleString('default', { month: 'short' }) + ' ' + d.getFullYear();
            if (monthTotals[mStr] !== undefined) {
                monthTotals[mStr] += item.price;
            } else {
                monthTotals[mStr] = item.price; // Catch older items if any
            }
        });

        // Ensure chronological order based on key presence (simplified)
        const labels2 = Object.keys(monthTotals);
        const data2 = Object.values(monthTotals);

        if (monthlyChartInstance) { monthlyChartInstance.destroy(); }

        const barColor = isLightMode ? '#8a2be2' : '#00f2fe';
        const txtColor = isLightMode ? '#1a1a2e' : '#fff';

        monthlyChartInstance = new Chart(ctx2, {
            type: 'bar',
            data: {
                labels: labels2,
                datasets: [{
                    label: 'Amount Spent',
                    data: data2,
                    backgroundColor: barColor,
                    borderRadius: 8,
                }]
            },
            options: {
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: { color: isLightMode ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)' },
                        ticks: { color: txtColor }
                    },
                    x: {
                        grid: { display: false },
                        ticks: { color: txtColor }
                    }
                }
            }
        });
    }

    // --- Settings & Data Portability ---

    function exportToCSV() {
        if (wishlist.length === 0) return showToast("Nothing to export!", "error");

        // Headers
        let csvContent = "data:text/csv;charset=utf-8,";
        csvContent += "ID,Name,Price,Priority,Category,URL,AddedAt,Purchased\n";

        wishlist.forEach(i => {
            // Escape commas and quotes in name/url
            const name = `"${i.name.replace(/"/g, '""')}"`;
            const url = `"${i.url.replace(/"/g, '""')}"`;
            let row = `${i.id},${name},${i.price},${i.priority},${i.category || 'other'},${url},${i.addedAt},${i.purchased}`;
            csvContent += row + "\r\n";
        });

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `cartly_master_export_${Date.now()}.csv`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        showToast("CSV Exported successfully!", "success");
    }

    function exportToJSON() {
        if (wishlist.length === 0) return showToast("Nothing to export!", "error");

        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(wishlist, null, 2));
        const link = document.createElement("a");
        link.setAttribute("href", dataStr);
        link.setAttribute("download", `cartly_master_export_${Date.now()}.json`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        showToast("JSON Exported successfully!", "success");
    }

    function importData() {
        const file = importFile.files[0];
        if (!file) return showToast("Please select a JSON file to import.", "error");

        const reader = new FileReader();
        reader.onload = function (e) {
            try {
                const importedData = JSON.parse(e.target.result);
                if (Array.isArray(importedData)) {
                    wishlist = importedData;
                    saveData();
                    renderWishlist();
                    showToast("Data imported successfully! Welcome back.", "success");
                    importFile.value = ''; // Reset
                } else {
                    showToast("Invalid JSON file format.", "error");
                }
            } catch (err) {
                console.error("Import error:", err);
                showToast("Failed to parse the file.", "error");
            }
        };
        reader.readAsText(file);
    }

    function clearAllData() {
        if (confirm("DANGER: Are you sure you want to permanently delete all your wishlist items, history, and subscriptions? This cannot be undone.")) {
            wishlist = [];
            budget = 0;
            subscriptions = [];
            localStorage.removeItem('wishlist');
            localStorage.removeItem('budget');
            localStorage.removeItem('subscriptions');
            updateBudgetDisplay();
            renderWishlist();
            renderSubscriptions();
            showToast("All data has been cleared.", "error");
        }
    }

    // --- Helpers ---
    function showToast(message, type = "info") {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;

        let icon = "information-circle-outline";
        if (type === 'success') icon = "checkmark-circle-outline";
        if (type === 'error') icon = "alert-circle-outline";

        toast.innerHTML = `<ion-icon name="${icon}" style="font-size: 1.2rem;"></ion-icon> <span>${message}</span>`;
        toastContainer.appendChild(toast);

        setTimeout(() => {
            if (toast.parentElement) toast.remove();
        }, 3100);
    }

    function saveData() {
        try {
            localStorage.setItem('wishlist', JSON.stringify(wishlist));
            return true;
        } catch (e) {
            console.error("Error saving data:", e);
            return false;
        }
    }

    function saveSubs() {
        try {
            localStorage.setItem('subscriptions', JSON.stringify(subscriptions));
        } catch (e) {
            console.error("Error saving subscriptions:", e);
        }
    }
});
