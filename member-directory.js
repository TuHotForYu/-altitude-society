
(() => {

    "use strict";

    const colors = {
        1: "#b9c1c9",
        2: "#d9ba7b",
        3: "#bca4d9",
        4: "#dfbf85",
        5: "#83bca3"
    };

    let initialized = false;

    const money = value =>
        new Intl.NumberFormat("de-DE", {
            style: "currency",
            currency: "EUR",
            maximumFractionDigits: 0
        }).format(Number(value) || 0);

    const escape = value =>
        String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");

    function authorized() {

        return Boolean(
            window.AltitudeDirector?.isLoggedIn()
        );

    }

    function formatDate(value) {

        if (!value) return "Nicht festgelegt";

        const date = new Date(value);

        return Number.isFinite(date.getTime())
            ? date.toLocaleDateString("de-DE")
            : "Nicht festgelegt";

    }

    function addStyles() {

        const style = document.createElement("style");

        style.textContent = `

            .md-directory {
                margin: 35px 0;
            }

            .md-controls {
                display: grid;
                grid-template-columns: 2fr 1fr;
                gap: 12px;
                margin: 25px 0;
            }

            .md-row {
                display: flex;
                align-items: center;
                gap: 16px;
                padding: 18px 0;
                border-bottom: 1px solid #c4ae8525;
            }

            .md-avatar {
                width: 44px;
                height: 44px;
                flex-shrink: 0;
                border: 1px solid currentColor;
                border-radius: 50%;
                display: grid;
                place-items: center;
                font-family: "Cormorant Garamond", serif;
                font-size: 19px;
            }

            .md-identity {
                flex: 1;
                min-width: 0;
            }

            .md-name {
                font-size: 13px;
                overflow-wrap: anywhere;
            }

            .md-meta {
                font-size: 9px;
                color: #a49e91;
                letter-spacing: 1px;
                margin-top: 6px;
            }

            .md-pagination {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                margin-top: 25px;
                font-size: 11px;
                color: #a49e91;
            }

            .md-overlay {
                position: fixed;
                inset: 0;
                z-index: 999999;
                background: #000b;
                backdrop-filter: blur(12px);
                display: grid;
                place-items: center;
                padding: 20px;
            }

            .md-profile {
                width: min(620px, 100%);
                max-height: 85svh;
                overflow-y: auto;
                background: #101410;
                border: 1px solid #c4ae8555;
                padding: 35px;
                box-shadow: 0 25px 100px #0008;
            }

            .md-profile h2 {
                font-size: 45px;
                margin: 20px 0;
            }

            .md-card-number {
                font-family: "Cormorant Garamond", serif;
                font-size: clamp(24px, 5vw, 36px);
                letter-spacing: 3px;
                padding: 25px 0;
                color: #c4ae85;
            }

            .md-close {
                float: right;
                background: transparent;
                border: 0;
                color: #c4ae85;
                font-size: 26px;
            }

            @media(max-width:600px) {

                .md-controls {
                    grid-template-columns: 1fr;
                }

                .md-profile {
                    padding: 25px;
                }

                .md-row {
                    gap: 10px;
                }

            }

        `;

        document.head.appendChild(style);

    }

    function detail(label, value) {

        return `
            <div>
                <div class="detail-label">
                    ${escape(label)}
                </div>
                <div class="detail-value">
                    ${escape(value)}
                </div>
            </div>
        `;

    }

    function openProfile(number, classified) {

        if (!authorized()) return;

        const member = AltitudeDatabase.getMembers()
            .find(item =>
                String(item.number) === String(number)
            );

        if (!member) return;

        if ((Number(member.level) === 5) !== classified) {
            return;
        }

        document.querySelector(".md-overlay")?.remove();

        const overlay = document.createElement("div");

        overlay.className = "md-overlay";

        const requests = AltitudeDatabase.getRequests()
            .filter(request =>
                String(request.memberNumber) ===
                String(member.number)
            );

        overlay.innerHTML = `

            <div class="md-profile">

                <button class="md-close"
                        aria-label="Schließen">×</button>

                <div class="tag"
                     style="color:${colors[member.level]}">

                    ${escape(member.membership)}
                    · PRIVATE MEMBER

                </div>

                <h2>${escape(member.name)}</h2>

                <div class="detail-label">
                    Persönliche Mitgliedsnummer
                </div>

                <div class="md-card-number">
                    ${escape(member.number)}
                </div>

                <button class="action md-copy">
                    Kartennummer kopieren
                </button>

                <div class="details">

                    ${detail(
                        "Mitgliedschaft",
                        member.membership
                    )}

                    ${detail(
                        "Status",
                        member.status === "active"
                            ? "Aktiv"
                            : member.status
                    )}

                    ${detail(
                        "Jahresbeitrag",
                        money(member.annualFee)
                    )}

                    ${detail(
                        "Flugrabatt",
                        member.discount + " %"
                    )}

                    ${detail(
                        "Mitglied seit",
                        formatDate(member.joinedAt)
                    )}

                    ${detail(
                        "Nächste Verlängerung",
                        formatDate(member.nextRenewalAt)
                    )}

                    ${detail(
                        "Abgeschlossene Reisen",
                        member.completedFlights || 0
                    )}

                    ${detail(
                        "Flugausgaben",
                        money(member.totalFlightSpend)
                    )}

                </div>

                <div class="tag">Travel History</div>

                ${requests.length

                    ? requests.slice(0,20).map(request => `

                        <div class="activity-row">

                            <div>
                                ${escape(request.departure || request.service)}
                                →
                                ${escape(request.destination || "")}

                                <div class="activity-date">
                                    ${escape(request.reference)}
                                </div>
                            </div>

                            <div>
                                ${money(request.finalPrice)}
                            </div>

                        </div>

                    `).join("")

                    : `<p style="margin-top:20px">
                        Noch keine Reiseanfragen vorhanden.
                       </p>`}

                <div class="actions">

                    <a class="action"
                       href="access.html"
                       target="_blank"
                       rel="noopener">

                        Kundenanmeldung öffnen

                    </a>

                </div>

                <p class="md-meta">
                    FIKTIVES MITGLIED · LOKALE SIMULATION
                </p>

            </div>

        `;

        overlay.querySelector(".md-close")
            .addEventListener("click", () => {
                overlay.remove();
            });

        overlay.addEventListener("click", event => {

            if (event.target === overlay) {
                overlay.remove();
            }

        });

        overlay.querySelector(".md-copy")
            .addEventListener("click", async event => {

                if (!authorized()) {

                    overlay.remove();
                    return;

                }

                try {

                    await navigator.clipboard.writeText(
                        String(member.number)
                    );

                    event.target.textContent =
                        "Kartennummer kopiert";

                } catch (error) {

                    prompt(
                        "Kartennummer kopieren:",
                        String(member.number)
                    );

                }

            });

        document.body.appendChild(overlay);

    }

    function createDirectory(target, classified = false) {

        if (!target) return;

        const section = document.createElement("div");

        section.className = "md-directory";

        section.innerHTML = `

            <div class="eyebrow">

                ${classified
                    ? "Restricted Member Records"
                    : "Private Member Records"}

            </div>

            <h2 class="section-title">

                ${classified
                    ? "The AETHER Registry."
                    : "The Member Directory."}

            </h2>

            <p class="section-description">
                Persönliche Mitgliederdaten und Kartennummern.
            </p>

            <div class="md-controls">

                <input class="md-search"
                       placeholder="Name oder Kartennummer suchen">

                <select class="md-filter">

                    ${classified

                        ? `<option value="5">AETHER</option>`

                        : `
                            <option value="all">
                                Alle Mitgliedschaften
                            </option>
                            <option value="1">NOIR</option>
                            <option value="2">AUREL</option>
                            <option value="3">ECLIPSE</option>
                            <option value="4">OBSIDIAN</option>
                        `}

                </select>

            </div>

            <div class="card">

                <div class="tag md-count"></div>

                <div class="md-results"></div>

                <div class="md-pagination">

                    <button class="action md-prev">
                        Zurück
                    </button>

                    <span class="md-page"></span>

                    <button class="action md-next">
                        Weiter
                    </button>

                </div>

            </div>

        `;

        target.appendChild(section);

        let page = 1;

        const pageSize = 15;

        const search = section.querySelector(".md-search");
        const filter = section.querySelector(".md-filter");
        const results = section.querySelector(".md-results");
        const previous = section.querySelector(".md-prev");
        const next = section.querySelector(".md-next");

        function render() {

            if (!authorized()) {

                section.remove();
                return;

            }

            const query = search.value
                .trim()
                .toLowerCase();

            const members = AltitudeDatabase.getMembers()

                .filter(member =>

                    classified

                        ? Number(member.level) === 5

                        : Number(member.level) !== 5

                )

                .filter(member =>

                    filter.value === "all" ||

                    Number(member.level) ===
                    Number(filter.value)

                )

                .filter(member =>

                    String(member.name || "")
                        .toLowerCase()
                        .includes(query) ||

                    String(member.number)
                        .includes(query)

                )

                .sort((a,b) =>

                    Number(b.level) - Number(a.level) ||

                    String(a.name).localeCompare(
                        String(b.name)
                    )

                );

            const pages = Math.max(
                1,
                Math.ceil(members.length / pageSize)
            );

            page = Math.max(
                1,
                Math.min(page, pages)
            );

            const visible = members.slice(
                (page - 1) * pageSize,
                page * pageSize
            );

            section.querySelector(".md-count")
                .textContent =
                    members.length + " Mitglieder";

            section.querySelector(".md-page")
                .textContent =
                    page + " / " + pages;

            previous.disabled = page <= 1;
            next.disabled = page >= pages;

            results.innerHTML = visible.length

                ? visible.map(member => {

                    const initials = String(
                        member.name || "Private Member"
                    )
                    .split(/\s+/)
                    .slice(0,2)
                    .map(part => part[0] || "")
                    .join("")
                    .toUpperCase();

                    return `

                        <div class="md-row">

                            <div class="md-avatar"
                                 style="color:${colors[member.level]}">

                                ${escape(initials)}

                            </div>

                            <div class="md-identity">

                                <div class="md-name">
                                    ${escape(member.name)}
                                </div>

                                <div class="md-meta">

                                    ${escape(member.membership)}

                                    · ••••••${escape(
                                        String(member.number).slice(-4)
                                    )}

                                </div>

                            </div>

                            <button class="action"
                                    data-member="${escape(member.number)}">

                                Profil

                            </button>

                        </div>

                    `;

                }).join("")

                : `<div class="empty">
                    Keine Mitglieder gefunden.
                   </div>`;

        }

        search.addEventListener("input", () => {

            page = 1;
            render();

        });

        filter.addEventListener("change", () => {

            page = 1;
            render();

        });

        previous.addEventListener("click", () => {

            page--;
            render();

        });

        next.addEventListener("click", () => {

            page++;
            render();

        });

        results.addEventListener("click", event => {

            const button = event.target.closest(
                "[data-member]"
            );

            if (button) {

                openProfile(
                    button.dataset.member,
                    classified
                );

            }

        });

        document.addEventListener(
            "altitude:membershipchange",
            render
        );

        document.addEventListener(
            "altitude:databasechange",
            render
        );

        window.addEventListener("storage", event => {

            if (event.key === "altitude-members") {
                render();
            }

        });

        document.querySelectorAll("[data-panel]")
            .forEach(button => {

                button.addEventListener("click", () => {

                    if (
                        button.dataset.panel === target.id
                    ) {
                        render();
                    }

                });

            });

        render();

    }

    function initialize() {

        if (initialized || !authorized()) return;

        if (!window.AltitudeEngine) return;

        if (!AltitudeEngine.getOverview().initialized) {
            return;
        }

        initialized = true;

        addStyles();

        createDirectory(
            document.getElementById("members"),
            false
        );

        createDirectory(
            document.getElementById("classified"),
            true
        );

        const department = location.hash.slice(1);

        const allowed = [
            "dashboard",
            "reservations",
            "fleet",
            "members",
            "finance",
            "executive",
            "market",
            "classified"
        ];

        if (allowed.includes(department)) {

            document.querySelector(
                '[data-panel="' + department + '"]'
            )?.click();

            document.getElementById("workspace")
                ?.scrollIntoView();

        }

    }

    document.addEventListener(
        "altitude:engine",
        event => {

            if (event.detail.type === "ready") {
                initialize();
            }

        }
    );

    initialize();

})();
