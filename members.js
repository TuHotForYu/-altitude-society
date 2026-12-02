
(function () {

    "use strict";

    const DAY = 86400000;
    const KEY = "altitude-membership-system";

    const FIRST_NAMES = [
        "Alexander", "Victoria", "Sebastian",
        "Charlotte", "Maximilian", "Isabelle",
        "Leonardo", "Adrian", "Sophia",
        "Gabriel", "Eleanor", "Raphael",
        "Arthur", "Camille", "Julian",
        "Vincent", "Valentina", "Nicholas"
    ];

    const LAST_NAMES = [
        "de Montclair", "Sterling", "Laurent",
        "Valmont", "Beaumont", "Sinclair",
        "Harrington", "Moreau", "Fontaine",
        "Westbrook", "Rothwell", "Delacroix",
        "Montgomery", "Evermont", "Kingsley"
    ];

    const COUNTRIES = [
        "Monaco",
        "Schweiz",
        "Deutschland",
        "Frankreich",
        "Vereinigtes Königreich",
        "USA",
        "Vereinigte Arabische Emirate",
        "Singapur",
        "Italien",
        "Luxemburg"
    ];

    const INDUSTRIES = [
        "Technologie",
        "Immobilien",
        "Investmentgesellschaft",
        "Luxusgüter",
        "Internationale Industrie",
        "Private Equity",
        "Familienunternehmen",
        "Finanzdienstleistungen",
        "Mode und Design"
    ];

    const INTERVALS = {
        1: [5, 10],
        2: [15, 30],
        3: [60, 120],
        4: [720, 1440],
        5: [4320, 10080]
    };

    function db() {
        return window.AltitudeDatabase;
    }

    function clock() {
        return window.AltitudeClock;
    }

    function now() {
        return clock().now();
    }

    function iso(timestamp = now()) {
        return new Date(timestamp).toISOString();
    }

    function random(min, max) {
        return Math.floor(
            Math.random() * (max - min + 1)
        ) + min;
    }

    function choose(items) {
        return items[random(0, items.length - 1)];
    }

    function read() {

        try {

            const saved = JSON.parse(
                localStorage.getItem(KEY) || "{}"
            );

            return {
                candidates: [],
                nextCandidates: {},
                generatedCount: 0,
                enabled: true,
                ...saved
            };

        } catch (error) {

            return {
                candidates: [],
                nextCandidates: {},
                generatedCount: 0,
                enabled: true
            };

        }

    }

    function save(state) {

        localStorage.setItem(
            KEY,
            JSON.stringify(state)
        );

        document.dispatchEvent(
            new CustomEvent("altitude:membershipchange")
        );

        return state;

    }

    /* MEMBERSHIP CAPACITY */

    function getCapacity(level) {

        const tier = db().getTier(level);

        if (!tier) {
            throw new Error("INVALID_MEMBERSHIP");
        }

        const active = db().getMembers()
            .filter(member =>
                member.level === level &&
                member.status === "active"
            ).length;

        const reserved = read().candidates
            .filter(candidate =>
                candidate.level === level &&
                candidate.status === "invited"
            ).length;

        return {
            level,
            name: tier.name,
            limit: tier.limit,
            active,
            reserved,
            available: Math.max(
                0,
                tier.limit - active - reserved
            )
        };

    }

    /* CANDIDATE SCHEDULER */

    function scheduleNext(level) {

        const interval = INTERVALS[level];

        if (!interval) {
            throw new Error("INVALID_MEMBERSHIP");
        }

        const state = read();

        state.nextCandidates[level] =
            Date.now() +
            random(interval[0], interval[1]) * 60000;

        save(state);

        return state.nextCandidates[level];

    }

    function initialize() {

        const state = read();

        for (let level = 1; level <= 5; level++) {

            if (
                !Number.isFinite(
                    state.nextCandidates[level]
                )
            ) {

                const interval = INTERVALS[level];

                state.nextCandidates[level] =
                    Date.now() +
                    random(
                        interval[0],
                        interval[1]
                    ) * 60000;

            }

        }

        save(state);

        return getOverview();

    }

    /* CANDIDATE PROFILES */

    function createProfile(level) {

        const tier = db().getTier(level);

        if (!tier) {
            throw new Error("INVALID_MEMBERSHIP");
        }

        const wealthRanges = {
            1: [5000000, 30000000],
            2: [30000000, 150000000],
            3: [150000000, 750000000],
            4: [750000000, 5000000000],
            5: [5000000000, 40000000000]
        };

        const range = wealthRanges[level];

        const existingMembers = db().getMembers()
            .filter(member =>
                member.status === "active" &&
                member.level === level - 1
            );

        const currentCandidates = read().candidates;

        const eligible = existingMembers.filter(member =>
            !currentCandidates.some(candidate =>
                candidate.existingMemberNumber ===
                    member.number &&
                [
                    "pending",
                    "invited",
                    "watchlist"
                ].includes(candidate.status)
            )
        );

        const upgrade =
            level > 1 &&
            eligible.length > 0 &&
            Math.random() < 0.6;

        const member = upgrade
            ? choose(eligible)
            : null;

        const name = member &&
            !member.name.startsWith("Private Member ")
                ? member.name
                : choose(FIRST_NAMES) + " " +
                    choose(LAST_NAMES);

        const wealth = Math.round(
            random(range[0], range[1]) / 1000000
        ) * 1000000;

        return {

            reference: db().createId("AS-C"),

            name,

            age: random(35, 75),

            country: member?.country ||
                choose(COUNTRIES),

            industry: choose(INDUSTRIES),

            estimatedWealth: wealth,

            level,

            membership: tier.name,

            annualFee: tier.fee,

            existingMemberNumber:
                member?.number || null,

            currentMembership:
                member?.membership || null,

            completedFlights:
                member?.completedFlights || 0,

            totalFlightSpend:
                member?.totalFlightSpend || 0,

            recommendation: level === 5
                ? "Vertrauliche interne Empfehlung"
                : upgrade
                    ? "Bestehendes Mitglied"
                    : "Internationales Mitgliedernetzwerk",

            suitability: level === 5
                ? random(94, 99)
                : random(75, 99),

            classified: level === 5,

            status: "pending",

            createdAt: iso(),

            simulated: true

        };

    }

    /* INVITATION OFFICE */

    function getCandidates() {
        return read().candidates;
    }

    function getCandidate(reference) {

        return getCandidates().find(candidate =>
            candidate.reference === reference
        ) || null;

    }

    function updateCandidate(reference, changes) {

        const state = read();

        const index = state.candidates.findIndex(
            candidate =>
                candidate.reference === reference
        );

        if (index === -1) {
            throw new Error("CANDIDATE_NOT_FOUND");
        }

        state.candidates[index] = {
            ...state.candidates[index],
            ...changes,
            reference,
            updatedAt: iso()
        };

        save(state);

        return state.candidates[index];

    }

    function generateCandidate(level) {

        level = Number(level);

        const capacity = getCapacity(level);

        const candidate = createProfile(level);

        if (capacity.available === 0) {
            candidate.status = "watchlist";
        }

        const state = read();

        state.candidates.unshift(candidate);

        state.generatedCount++;

        save(state);

        db().addActivity(
            "membership",
            level === 5
                ? "Vertraulicher AETHER-Kandidat"
                : "Neue " + candidate.membership +
                    " Mitgliedschaftsanfrage",
            candidate.reference
        );

        document.dispatchEvent(
            new CustomEvent("altitude:newcandidate", {
                detail: candidate
            })
        );

        return candidate;

    }

    function requireDirector() {

        if (
            !window.AltitudeDirector ||
            !AltitudeDirector.isLoggedIn()
        ) {
            throw new Error("DIRECTOR_ACCESS_REQUIRED");
        }

    }

    function invite(reference) {

        requireDirector();

        const candidate = getCandidate(reference);

        if (!candidate) {
            throw new Error("CANDIDATE_NOT_FOUND");
        }

        if (
            !["pending", "watchlist"]
                .includes(candidate.status)
        ) {
            throw new Error("INVALID_CANDIDATE_STATUS");
        }

        if (
            getCapacity(candidate.level).available < 1
        ) {
            throw new Error("MEMBERSHIP_FULL");
        }

        const result = updateCandidate(reference, {

            status: "invited",

            invitedAt: iso(),

            responseAt: iso(
                now() + random(1, 7) * DAY
            ),

            approvedBy: "AS.FOUNDER"

        });

        db().addActivity(
            "membership",
            "Persönliche Einladung versendet",
            reference
        );

        return result;

    }

    function watch(reference) {

        requireDirector();

        const candidate = getCandidate(reference);

        if (
            !candidate ||
            !["pending", "watchlist"]
                .includes(candidate.status)
        ) {
            throw new Error("INVALID_CANDIDATE_STATUS");
        }

        return updateCandidate(reference, {
            status: "watchlist"
        });

    }

    function reject(reference) {

        requireDirector();

        const candidate = getCandidate(reference);

        if (
            !candidate ||
            !["pending", "watchlist", "invited"]
                .includes(candidate.status)
        ) {
            throw new Error("INVALID_CANDIDATE_STATUS");
        }

        return updateCandidate(reference, {

            status: "rejected",

            rejectedAt: iso()

        });

    }

    /* MEMBERSHIP UPGRADES */

    function upgradeMember(candidate) {

        const oldMember = db().getMember(
            candidate.existingMemberNumber
        );

        if (
            !oldMember ||
            oldMember.status !== "active" ||
            oldMember.level >= candidate.level
        ) {
            throw new Error("UPGRADE_NOT_AVAILABLE");
        }

        const tier = db().getTier(candidate.level);

        const active = db().getMembers()
            .filter(member =>
                member.level === tier.level &&
                member.status === "active"
            ).length;

        if (active >= tier.limit) {
            throw new Error("MEMBERSHIP_FULL");
        }

        const transactionReference =
            candidate.reference + "-UPGRADE";

        const alreadyPaid = db().getTransactions()
            .some(transaction =>
                transaction.reference ===
                    transactionReference
            );

        const remainingDays = Math.max(
            0,
            Math.min(
                365,
                (
                    Date.parse(oldMember.nextRenewalAt) -
                    now()
                ) / DAY
            )
        );

        const credit = Math.round(
            oldMember.annualFee *
            remainingDays / 365
        );

        const amount = Math.max(
            0,
            tier.fee - credit
        );

        const members = db().getMembers();

        let number;

        do {

            number = String(
                random(100000000, 999999999)
            ) + tier.level;

        } while (members.some(member =>
            member.number === number
        ));

        const renewal = new Date(now());

        renewal.setUTCFullYear(
            renewal.getUTCFullYear() + 1
        );

        if (!alreadyPaid && amount > 0) {

            db().addTransaction(

                "income",

                amount,

                "Membership Upgrade · " + tier.name,

                transactionReference,

                "membership"

            );

        }

        const upgraded = {

            ...oldMember,

            number,

            name: candidate.name,

            level: tier.level,

            membership: tier.name,

            annualFee: tier.fee,

            discount: tier.discount,

            nextRenewalAt: renewal.toISOString(),

            previousNumber: oldMember.number,

            previousMembership: oldMember.membership,

            upgradedAt: iso(),

            classified: tier.level === 5

        };

        const updatedMembers = members.map(member =>
            member.number === oldMember.number
                ? upgraded
                : member
        );

        db().saveMembers(updatedMembers);

        const requests = db().getRequests();

        db().saveRequests(
            requests.map(request =>
                request.memberNumber === oldMember.number
                    ? {
                        ...request,
                        memberNumber: number
                    }
                    : request
            )
        );

        db().addActivity(
            "membership",
            "Upgrade zu " + tier.name,
            number
        );

        return upgraded;

    }

    /* INVITATION RESPONSES */

    function processInvitations(
        timestamp = now(),
        offline = false
    ) {

        const invited = getCandidates()
            .filter(candidate =>

                candidate.status === "invited" &&

                Date.parse(candidate.responseAt) <=
                    timestamp

            );

        const results = [];

        for (const candidate of invited) {

            /*
             * Offline protection:
             * invitations cannot be declined
             * while the director is absent.
             */

            const acceptanceRate =
                candidate.level === 5 ? 0.9 : 0.8;

            if (
                !offline &&
                Math.random() > acceptanceRate
            ) {

                results.push(
                    updateCandidate(
                        candidate.reference,
                        {
                            status: "declined",
                            respondedAt: iso(timestamp)
                        }
                    )
                );

                continue;

            }

            try {

                let member;

                if (candidate.existingMemberNumber) {

                    member = upgradeMember(candidate);

                } else {

                    member = db().admitMember(

                        candidate,

                        candidate.level,

                        true

                    );

                }

                results.push(
                    updateCandidate(
                        candidate.reference,
                        {
                            status: "accepted",
                            memberNumber: member.number,
                            respondedAt: iso(timestamp)
                        }
                    )
                );

            } catch (error) {

                if (
                    error.message === "MEMBERSHIP_FULL" ||
                    error.message === "UPGRADE_NOT_AVAILABLE"
                ) {

                    results.push(
                        updateCandidate(
                            candidate.reference,
                            {
                                status: "watchlist",
                                reason: error.message
                            }
                        )
                    );

                } else {

                    throw error;

                }

            }

        }

        return results;

    }

    /* MEMBERSHIP RENEWALS */

    function processUntil(
        timestamp = now(),
        offline = false
    ) {

        const renewals =
            db().processMembershipRenewals(timestamp);

        const invitations =
            processInvitations(timestamp, offline);

        return {

            renewed: renewals.count,

            renewalIncome: renewals.income,

            accepted: invitations.filter(candidate =>
                candidate.status === "accepted"
            ).length,

            declined: invitations.filter(candidate =>
                candidate.status === "declined"
            ).length,

            offline

        };

    }

    /* AUTOMATIC CANDIDATES */

    function tick() {

        const state = read();

        if (
            !state.enabled ||
            document.hidden ||
            clock().getOverview().paused
        ) {
            return [];
        }

        const generated = [];

        for (let level = 1; level <= 5; level++) {

            const due = state.nextCandidates[level];

            if (
                !Number.isFinite(due) ||
                Date.now() < due
            ) {
                continue;
            }

            scheduleNext(level);

            const pending = getCandidates()
                .filter(candidate =>
                    candidate.level === level &&
                    [
                        "pending",
                        "invited",
                        "watchlist"
                    ].includes(candidate.status)
                ).length;

            const maximum = level === 5 ? 3 : 20;

            if (pending >= maximum) {
                continue;
            }

            generated.push(
                generateCandidate(level)
            );

        }

        return generated;

    }

    function getOverview() {

        const state = read();

        const candidates = state.candidates;

        return {

            ...db().getMembershipOverview(),

            pendingCandidates:
                candidates.filter(candidate =>
                    candidate.status === "pending"
                ).length,

            invited:
                candidates.filter(candidate =>
                    candidate.status === "invited"
                ).length,

            watchlist:
                candidates.filter(candidate =>
                    candidate.status === "watchlist"
                ).length,

            accepted:
                candidates.filter(candidate =>
                    candidate.status === "accepted"
                ).length,

            classifiedCandidates:
                candidates.filter(candidate =>
                    candidate.level === 5 &&
                    candidate.status === "pending"
                ).length,

            generatedCount: state.generatedCount,

            capacities: [1, 2, 3, 4, 5].map(
                getCapacity
            )

        };

    }

    window.AltitudeMembers = {

        initialize,

        getCapacity,

        getCandidates,
        getCandidate,

        generateCandidate,

        invite,
        watch,
        reject,

        processInvitations,
        processUntil,

        tick,

        getOverview

    };

})();
