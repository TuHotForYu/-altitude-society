
(function () {

    "use strict";

    const DAY = 86400000;
    const VERSION = "20261203";
    const KEY = "altitude-engine";
    const CLOCK_KEY = "altitude-company-clock";
    const LOCK_KEY = "altitude-engine-lock";

    const TAB_ID =
        Date.now().toString(36) +
        Math.random().toString(36).slice(2);

    let initialized = false;
    let initialization = null;
    let running = false;
    let timer = null;
    let lastError = null;

    const modules = [

        ["clock.js", "AltitudeClock"],
        ["database.js", "AltitudeDatabase"],
        ["simulation.js", "AltitudeSimulation"],
        ["operations.js", "AltitudeOperations"],
        ["members.js", "AltitudeMembers"],
        ["executive.js", "AltitudeExecutive"]

    ];

    function db() {
        return window.AltitudeDatabase;
    }

    function clock() {
        return window.AltitudeClock;
    }

    function simulation() {
        return window.AltitudeSimulation;
    }

    function operations() {
        return window.AltitudeOperations;
    }

    function members() {
        return window.AltitudeMembers;
    }

    function executive() {
        return window.AltitudeExecutive;
    }

    function directorPresent() {

        return !document.hidden &&
            Boolean(
                window.AltitudeDirector &&
                AltitudeDirector.isLoggedIn()
            );

    }

    function read() {

        try {

            return {
                lastHeartbeat: Date.now(),
                processedPeriods: 0,
                lastProcessedAt: null,
                lastOverheadDay: null,
                ...JSON.parse(
                    localStorage.getItem(KEY) || "{}"
                )
            };

        } catch (error) {

            return {
                lastHeartbeat: Date.now(),
                processedPeriods: 0,
                lastProcessedAt: null,
                lastOverheadDay: null
            };

        }

    }

    function save(state) {

        localStorage.setItem(
            KEY,
            JSON.stringify(state)
        );

        return state;

    }

    function emit(type, detail = {}) {

        document.dispatchEvent(
            new CustomEvent("altitude:engine", {
                detail: {
                    type,
                    ...detail
                }
            })
        );

    }

    /* AUTOMATIC MODULE LOADING */

    function loadScript(file, globalName) {

        if (window[globalName]) {

            return Promise.resolve();

        }

        return new Promise((resolve, reject) => {

            const script =
                document.createElement("script");

            script.src =
                file + "?v=" + VERSION;

            script.async = false;

            script.onload = () => {

                if (window[globalName]) {

                    resolve();

                } else {

                    reject(
                        new Error(
                            "MODULE_INVALID: " + file
                        )
                    );

                }

            };

            script.onerror = () => {

                reject(
                    new Error(
                        "MODULE_UNAVAILABLE: " + file
                    )
                );

            };

            document.head.appendChild(script);

        });

    }

    /* MULTI-TAB COORDINATION */

    async function withLock(callback) {

        if (
            navigator.locks &&
            navigator.locks.request
        ) {

            return navigator.locks.request(

                "altitude-company-engine",

                { mode: "exclusive" },

                callback

            );

        }

        let existing;

        try {

            existing = JSON.parse(
                localStorage.getItem(LOCK_KEY) ||
                "null"
            );

        } catch (error) {

            existing = null;

        }

        if (
            existing &&
            existing.owner !== TAB_ID &&
            existing.expires > Date.now()
        ) {

            return null;

        }

        localStorage.setItem(
            LOCK_KEY,
            JSON.stringify({
                owner: TAB_ID,
                expires: Date.now() + 120000
            })
        );

        const current = JSON.parse(
            localStorage.getItem(LOCK_KEY)
        );

        if (current.owner !== TAB_ID) {

            return null;

        }

        try {

            return await callback();

        } finally {

            const lock = JSON.parse(
                localStorage.getItem(LOCK_KEY) ||
                "null"
            );

            if (lock?.owner === TAB_ID) {

                localStorage.removeItem(LOCK_KEY);

            }

        }

    }

    /* SIMULATED CLOCK POSITION */

    function readClock() {

        const state = JSON.parse(
            localStorage.getItem(CLOCK_KEY) ||
            "null"
        );

        if (
            !state ||
            !Number.isFinite(state.simulatedTime)
        ) {

            throw new Error("CLOCK_STATE_INVALID");

        }

        return state;

    }

    function positionClock(timestamp) {

        const state = readClock();

        state.simulatedTime = timestamp;
        state.realTime = Date.now();

        localStorage.setItem(
            CLOCK_KEY,
            JSON.stringify(state)
        );

    }

    function stopAtDecision(timestamp) {

        const state = readClock();

        state.simulatedTime = timestamp;
        state.realTime = Date.now();

        /*
         * Cancel the remaining time jump.
         * The director can initiate a new jump
         * after resolving the decision.
         */

        state.pendingPeriods = [];

        localStorage.setItem(
            CLOCK_KEY,
            JSON.stringify(state)
        );

        emit("decision-required", {

            reference: state.pendingDecision,

            timestamp

        });

    }

    /* OPERATING EXPENSES */

    function processOverhead(timestamp, offline) {

        const state = read();

        const currentDay = Math.floor(
            timestamp / DAY
        );

        if (
            !Number.isFinite(
                state.lastOverheadDay
            )
        ) {

            state.lastOverheadDay = currentDay;

            save(state);

            return 0;

        }

        let expenses = 0;

        for (
            let day = state.lastOverheadDay + 1;
            day <= currentDay;
            day++
        ) {

            const reference =
                "AS-OVERHEAD-" + day;

            const exists = db()
                .getTransactions()
                .some(transaction =>
                    transaction.reference === reference
                );

            /*
             * Protected absence:
             * no additional fixed expenses
             * are charged during offline periods.
             */

            if (!offline && !exists) {

                const annualCost = db()
                    .getFleet()
                    .filter(aircraft =>

                        ![
                            "ordered",
                            "sold",
                            "retired"
                        ].includes(aircraft.status)

                    )
                    .reduce((total, aircraft) => {

                        const model = db().getModel(
                            aircraft.modelId
                        );

                        if (!model) {
                            return total;
                        }

                        return total +

                            Number(
                                model.annualCrewCost || 0
                            ) +

                            Number(
                                model.annualMaintenanceCost || 0
                            );

                    }, 0);

                const cost = Math.round(
                    annualCost / 365
                );

                if (
                    cost > 0 &&
                    db().getCompany().balance >= cost
                ) {

                    db().addTransaction(

                        "expense",

                        cost,

                        "Personal und laufende Flottenkosten",

                        reference,

                        "overhead",

                        day * DAY

                    );

                    expenses += cost;

                }

            }

            state.lastOverheadDay = day;

        }

        save(state);

        return expenses;

    }

    /* OFFLINE CAPITAL PROTECTION */

    function protectOfflineBalance(
        previousBalance,
        reference,
        timestamp
    ) {

        const balance =
            db().getCompany().balance;

        const difference =
            previousBalance - balance;

        if (difference <= 0) {

            return 0;

        }

        const transactionReference =
            reference + "-OFFLINE-PROTECTION";

        const exists = db()
            .getTransactions()
            .some(transaction =>

                transaction.reference ===
                    transactionReference

            );

        if (!exists) {

            db().addTransaction(

                "income",

                difference,

                "Simulierter Offline-Kapitalschutz",

                transactionReference,

                "offline-protection",

                timestamp

            );

            return difference;

        }

        return 0;

    }

    /* CHRONOLOGICAL EVENT BOUNDARIES */

    function nextBoundary(from, to) {

        const times = [

            to,

            (Math.floor(from / DAY) + 1) * DAY

        ];

        function add(value) {

            const time = typeof value === "number"
                ? value
                : Date.parse(value);

            if (
                Number.isFinite(time) &&
                time > from &&
                time <= to
            ) {

                times.push(time);

            }

        }

        add(
            executive().getOverview().nextEventAt
        );

        db().getMembers().forEach(member => {

            if (member.status === "active") {

                add(member.nextRenewalAt);

            }

        });

        db().getRequests().forEach(request => {

            if (
                ["confirmed", "in-progress"]
                    .includes(request.status)
            ) {

                add(request.departureAt);
                add(request.travelEnd);

            }

        });

        db().getFleet().forEach(aircraft => {

            if (aircraft.status === "ordered") {

                add(aircraft.deliveryAt);

            }

        });

        members().getCandidates()
            .forEach(candidate => {

                if (candidate.status === "invited") {

                    add(candidate.responseAt);

                }

            });

        const affairs = executive().getOverview();

        [

            ...affairs.investments,

            ...affairs.partnerships

        ].forEach(asset => {

            add(asset.nextPaymentAt);

        });

        return Math.min(...times);

    }

    /* PROCESS A TIME PERIOD */

    function processPeriod(period) {

        const offline =

            Boolean(period.offline) ||

            period.negativeEventsAllowed === false ||

            !directorPresent();

        const target = period.to;

        let cursor = period.from;

        let iterations = 0;

        const summary = {

            completedJourneys: 0,

            flightRevenue: 0,

            membershipRevenue: 0,

            investmentRevenue: 0,

            expenses: 0,

            protectedCapital: 0,

            offline

        };

        while (
            cursor < target &&
            iterations < 20000
        ) {

            const timestamp = nextBoundary(
                cursor,
                target
            );

            positionClock(timestamp);

            const previousBalance =
                db().getCompany().balance;

            const flightResult =
                operations().processUntil(

                    timestamp,

                    offline

                );

            const memberResult =
                members().processUntil(

                    timestamp,

                    offline

                );

            const executiveResult =
                executive().processUntil(

                    timestamp,

                    offline

                );

            const overhead =
                processOverhead(

                    timestamp,

                    offline

                );

            summary.completedJourneys +=
                flightResult.completed;

            summary.flightRevenue +=
                flightResult.revenue;

            summary.membershipRevenue +=
                memberResult.renewalIncome;

            summary.investmentRevenue +=
                executiveResult.income;

            summary.expenses +=

                flightResult.expenses +

                executiveResult.expenses +

                overhead;

            if (offline) {

                summary.protectedCapital +=
                    protectOfflineBalance(

                        previousBalance,

                        period.id + "-" + timestamp,

                        timestamp

                    );

            }

            clock().acknowledgePeriod(

                period.id,

                timestamp

            );

            cursor = timestamp;

            iterations++;

            if (
                !offline &&
                clock().getPendingDecision()
            ) {

                stopAtDecision(timestamp);

                return {

                    ...summary,

                    interrupted: true,

                    processedUntil: timestamp

                };

            }

        }

        const state = read();

        state.lastProcessedAt = cursor;

        state.processedPeriods++;

        save(state);

        return {

            ...summary,

            interrupted: false,

            processedUntil: cursor

        };

    }

    /* PROCESS ALL PENDING PERIODS */

    function processPendingPeriods() {

        const periods =
            clock().getPendingPeriods();

        const results = [];

        for (const period of periods) {

            const result = processPeriod(period);

            results.push(result);

            if (result.interrupted) {

                break;

            }

            if (
                result.processedUntil < period.to
            ) {

                break;

            }

        }

        if (results.length) {

            emit("time-processed", {

                results

            });

        }

        return results;

    }

    /* PROTECTED OFFLINE CATCH-UP */

    function recoverOffline() {

        const state = read();

        const absence = Math.max(

            0,

            Date.now() - state.lastHeartbeat

        );

        clock().synchronize(true);

        const periods =
            processPendingPeriods();

        const requests = absence > 120000

            ? simulation().catchUp(absence)

            : [];

        const updated = read();

        updated.lastHeartbeat = Date.now();

        save(updated);

        if (absence > 120000) {

            emit("offline-recovery", {

                absence,

                periods,

                newRequests: requests.length,

                protected: true

            });

        }

        return {

            absence,

            periods,

            requests

        };

    }

    /* MAIN ENGINE LOOP */

    async function tick() {

        if (!initialized || running) {

            return;

        }

        running = true;

        try {

            await withLock(async () => {

                const state = read();

                const absence =

                    Date.now() - state.lastHeartbeat;

                if (absence > 15000) {

                    recoverOffline();

                } else {

                    clock().synchronize(
                        !directorPresent()
                    );

                    processPendingPeriods();

                }

                if (!document.hidden) {

                    simulation().tick();

                    members().tick();

                }

                const updated = read();

                updated.lastHeartbeat = Date.now();

                save(updated);

                lastError = null;

                emit("update");

            });

        } catch (error) {

            lastError = error.message;

            console.error(
                "ALTITUDE ENGINE",
                error
            );

            emit("error", {

                message: error.message

            });

        } finally {

            running = false;

        }

    }

    /* EXECUTIVE TIME CONTROLS */

    function requireDirector() {

        if (
            !window.AltitudeDirector ||
            !AltitudeDirector.isLoggedIn()
        ) {

            throw new Error(
                "DIRECTOR_ACCESS_REQUIRED"
            );

        }

    }

    async function jumpDays(days) {

        requireDirector();

        return withLock(async () => {

            clock().synchronize(false);

            processPendingPeriods();

            if (clock().getPendingDecision()) {

                throw new Error(
                    "DECISION_REQUIRED"
                );

            }

            clock().jumpDays(days);

            const results =
                processPendingPeriods();

            const state = read();

            state.lastHeartbeat = Date.now();

            save(state);

            emit("time-jump", {

                days,

                results

            });

            return results;

        });

    }

    async function setSpeed(speed) {

        requireDirector();

        return withLock(async () => {

            clock().synchronize(false);

            processPendingPeriods();

            clock().setSpeed(speed);

            emit("speed-change", {

                speed

            });

            return speed;

        });

    }

    /* COMPANY DASHBOARD DATA */

    function getOverview() {

        if (!initialized) {

            return {

                initialized: false,

                error: lastError

            };

        }

        const finances =
            db().getFinancialOverview();

        const affairs =
            executive().getOverview();

        return {

            initialized: true,

            running,

            error: lastError,

            directorPresent:
                directorPresent(),

            clock: clock().getOverview(),

            company: db().getCompany(),

            finances: {

                ...finances,

                investmentValue:
                    affairs.investedCapital,

                totalAssets:

                    finances.assets +

                    affairs.investedCapital,

                totalNetAssets:

                    finances.netAssets +

                    affairs.investedCapital

            },

            fleet: operations().getOverview(),

            membership: members().getOverview(),

            simulation: simulation().getOverview(),

            executive: affairs,

            pendingRequests:
                db().getPendingRequests(),

            pendingDecisions:
                db().getPendingDecisions(),

            activity: db().getActivity().slice(0, 20),

            offlineProtection: true

        };

    }

    /* INITIALIZATION */

    async function initialize() {

        if (initialized) {

            return getOverview();

        }

        if (initialization) {

            return initialization;

        }

        initialization = (async () => {

            try {

                emit("loading");

                for (const module of modules) {

                    await loadScript(

                        module[0],

                        module[1]

                    );

                }

                await withLock(async () => {

                    clock().initialize();

                    await db().initialize();

                    await simulation().initialize();

                    await operations().initialize();

                    members().initialize();

                    executive().initialize();

                    recoverOffline();

                });

                initialized = true;

                start();

                emit("ready");

                return getOverview();

            } catch (error) {

                lastError = error.message;

                emit("error", {

                    message: error.message

                });

                console.error(error);

                throw error;

            } finally {

                initialization = null;

            }

        })();

        return initialization;

    }

    function start() {

        if (timer !== null) {

            return;

        }

        timer = setInterval(tick, 1000);

    }

    function stop() {

        if (timer !== null) {

            clearInterval(timer);

            timer = null;

        }

    }

    document.addEventListener(

        "visibilitychange",

        () => {

            if (!document.hidden && initialized) {

                tick();

            }

        }

    );

    window.addEventListener(

        "pageshow",

        () => {

            if (initialized) {

                tick();

            }

        }

    );

    window.AltitudeEngine = {

        initialize,

        start,

        stop,

        tick,

        jumpDays,

        setSpeed,

        getOverview

    };

    function boot() {

        initialize().catch(error => {

            console.error(
                "ALTITUDE initialization failed",
                error
            );

        });

    }

    if (document.readyState === "loading") {

        document.addEventListener(

            "DOMContentLoaded",

            boot,

            { once: true }

        );

    } else {

        boot();

    }

})();
