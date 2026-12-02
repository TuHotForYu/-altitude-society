
(function () {

    "use strict";

    const KEY = "altitude-company-clock";
    const DAY = 86400000;

    const SPEEDS = {
        paused: 0,
        normal: 1440,
        fast: 14400,
        express: 86400
    };

    const DEFAULTS = {
        simulatedTime: Date.UTC(2026, 11, 2, 8),
        realTime: Date.now(),
        speed: "normal",
        offlineProtection: true,
        pendingDecision: null,
        pendingPeriods: [],
        version: 1
    };

    function read() {

        try {

            const saved = JSON.parse(
                localStorage.getItem(KEY) || "null"
            );

            if (saved && Number.isFinite(saved.simulatedTime)) {

                return {
                    ...DEFAULTS,
                    ...saved
                };

            }

        } catch (error) {

            console.error("Clock error", error);

        }

        return {
            ...DEFAULTS,
            realTime: Date.now(),
            pendingPeriods: []
        };

    }

    function save(state) {

        localStorage.setItem(
            KEY,
            JSON.stringify(state)
        );

        return state;

    }

    function notify(type, detail = {}) {

        document.dispatchEvent(
            new CustomEvent("altitude:clock", {
                detail: {
                    type,
                    ...detail
                }
            })
        );

    }

    function createPeriod(from, to, offline) {

        return {

            id: "AS-TIME-" +
                Date.now().toString(36) +
                "-" +
                Math.random().toString(36).slice(2, 9),

            from,

            to,

            offline,

            negativeEventsAllowed: !offline

        };

    }

    function advance(state, milliseconds, offline) {

        if (
            !Number.isFinite(milliseconds) ||
            milliseconds <= 0 ||
            state.pendingDecision
        ) {

            return state;

        }

        const from = state.simulatedTime;

        state.simulatedTime += milliseconds;

        const period = createPeriod(
            from,
            state.simulatedTime,
            offline
        );

        const previous =
            state.pendingPeriods[
                state.pendingPeriods.length - 1
            ];

        if (
            previous &&
            previous.offline === offline &&
            previous.to === from
        ) {

            previous.to = state.simulatedTime;

        } else {

            state.pendingPeriods.push(period);

        }

        return state;

    }

    function synchronize(offline = false) {

        const state = read();

        const now = Date.now();

        const elapsed = Math.max(
            0,
            now - state.realTime
        );

        const speed =
            SPEEDS[state.speed] ?? SPEEDS.normal;

        /*
         * Long interruptions are treated
         * as protected offline periods.
         */

        const protectedPeriod =
            offline || elapsed > 15000;

        /*
         * Offline progression is limited
         * to 30 simulated days per absence.
         */

        const progression = protectedPeriod
            ? Math.min(elapsed * speed, 30 * DAY)
            : elapsed * speed;

        advance(
            state,
            progression,
            protectedPeriod
        );

        state.realTime = now;

        save(state);

        notify("update", {
            timestamp: state.simulatedTime,
            offline: protectedPeriod
        });

        return state;

    }

    function initialize() {

        return synchronize(true);

    }

    function now() {

        return read().simulatedTime;

    }

    function getDate() {

        return new Date(now());

    }

    function getISODate() {

        return getDate().toISOString();

    }

    function getCalendarDate() {

        return getISODate().slice(0, 10);

    }

    function getSpeed() {

        return read().speed;

    }

    function setSpeed(speed) {

        if (
            !Object.prototype.hasOwnProperty.call(
                SPEEDS,
                speed
            )
        ) {

            throw new Error("INVALID_SPEED");

        }

        synchronize();

        const state = read();

        state.speed = speed;

        state.realTime = Date.now();

        save(state);

        notify("speedchange", { speed });

        return state;

    }

    function pause() {

        return setSpeed("paused");

    }

    function resume() {

        return setSpeed("normal");

    }

    function jumpDays(days) {

        days = Number(days);

        if (
            !Number.isFinite(days) ||
            days <= 0 ||
            days > 365
        ) {

            throw new Error("INVALID_TIME_JUMP");

        }

        synchronize();

        const state = read();

        if (state.pendingDecision) {

            throw new Error("DECISION_REQUIRED");

        }

        advance(
            state,
            days * DAY,
            false
        );

        state.realTime = Date.now();

        save(state);

        notify("timejump", {
            days,
            timestamp: state.simulatedTime
        });

        return state;

    }

    function requireDecision(reference) {

        const state = read();

        state.pendingDecision = reference;

        state.realTime = Date.now();

        save(state);

        notify("decisionrequired", {
            reference
        });

    }

    function resolveDecision(reference) {

        const state = read();

        if (
            state.pendingDecision !== reference
        ) {

            return false;

        }

        state.pendingDecision = null;

        state.realTime = Date.now();

        save(state);

        notify("decisionresolved", {
            reference
        });

        return true;

    }

    function getPendingDecision() {

        return read().pendingDecision;

    }

    function getPendingPeriods() {

        return read().pendingPeriods.map(
            period => ({ ...period })
        );

    }

    function acknowledgePeriod(id, processedUntil) {

        const state = read();

        const index = state.pendingPeriods.findIndex(
            period => period.id === id
        );

        if (index === -1) {

            return false;

        }

        const period = state.pendingPeriods[index];

        if (
            !Number.isFinite(processedUntil) ||
            processedUntil < period.from ||
            processedUntil > period.to
        ) {

            return false;

        }

        if (processedUntil === period.to) {

            state.pendingPeriods.splice(index, 1);

        } else {

            period.from = processedUntil;

        }

        save(state);

        return true;

    }

    function formatDate(language = "de") {

        return new Intl.DateTimeFormat(
            language === "en" ? "en-GB" : "de-DE",
            {
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "UTC"
            }
        ).format(getDate());

    }

    function formatTime(language = "de") {

        return new Intl.DateTimeFormat(
            language === "en" ? "en-GB" : "de-DE",
            {
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
                timeZone: "UTC"
            }
        ).format(getDate());

    }

    function getOverview() {

        const state = read();

        return {

            timestamp: state.simulatedTime,

            date: formatDate(),

            time: formatTime(),

            speed: state.speed,

            paused:
                state.speed === "paused" ||
                Boolean(state.pendingDecision),

            offlineProtection: true,

            pendingDecision: state.pendingDecision,

            pendingPeriods:
                state.pendingPeriods.length

        };

    }

    window.AltitudeClock = {

        initialize,
        synchronize,

        now,
        getDate,
        getISODate,
        getCalendarDate,

        getSpeed,
        setSpeed,

        pause,
        resume,
        jumpDays,

        requireDecision,
        resolveDecision,
        getPendingDecision,

        getPendingPeriods,
        acknowledgePeriod,

        formatDate,
        formatTime,
        getOverview

    };

})();
