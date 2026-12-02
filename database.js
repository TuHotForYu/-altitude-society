
(function () {
    "use strict";

    const DAY = 86400000;
    const START_CAPITAL = 1000000000;
    const VERSION = 2;

    const KEYS = {
        company: "altitude-company",
        fleet: "altitude-fleet",
        requests: "altitude-requests",
        members: "altitude-members",
        transactions: "altitude-transactions",
        simulation: "altitude-simulation",
        activity: "altitude-activity",
        decisions: "altitude-decisions",
        version: "altitude-database-version"
    };

    const TIERS = [
        {
            level: 1,
            name: "NOIR",
            fee: 12500,
            limit: 1000,
            initial: 780,
            discount: 5
        },
        {
            level: 2,
            name: "AUREL",
            fee: 30000,
            limit: 350,
            initial: 280,
            discount: 10
        },
        {
            level: 3,
            name: "ECLIPSE",
            fee: 65000,
            limit: 100,
            initial: 85,
            discount: 15
        },
        {
            level: 4,
            name: "OBSIDIAN",
            fee: 150000,
            limit: 25,
            initial: 21,
            discount: 20
        },
        {
            level: 5,
            name: "AETHER",
            fee: 2500000,
            limit: 5,
            initial: 3,
            discount: 25,
            classified: true
        }
    ];

    let catalog = [];

    function now() {
        return window.AltitudeClock
            ? AltitudeClock.now()
            : Date.UTC(2026, 11, 2, 8);
    }

    function iso(timestamp = now()) {
        return new Date(timestamp).toISOString();
    }

    function nextYear(timestamp) {
        const date = new Date(timestamp);
        const month = date.getUTCMonth();

        date.setUTCFullYear(
            date.getUTCFullYear() + 1
        );

        if (date.getUTCMonth() !== month) {
            date.setUTCDate(0);
        }

        return date.getTime();
    }

    function read(key, fallback) {
        try {
            const value = localStorage.getItem(key);

            return value === null
                ? fallback
                : JSON.parse(value);

        } catch (error) {
            console.error("Database error", error);
            return fallback;
        }
    }

    function write(key, value) {
        localStorage.setItem(
            key,
            JSON.stringify(value)
        );

        document.dispatchEvent(
            new CustomEvent("altitude:databasechange", {
                detail: { key }
            })
        );

        return value;
    }

    function createId(prefix) {
        return prefix + "-" +
            Date.now().toString(36).toUpperCase() +
            "-" +
            Math.random().toString(36)
                .slice(2, 9).toUpperCase();
    }

    /* AIRCRAFT CATALOG */

    async function loadCatalog() {
        const response = await fetch(
            "aircraft-catalog.json",
            { cache: "no-cache" }
        );

        if (!response.ok) {
            throw new Error("CATALOG_UNAVAILABLE");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
            throw new Error("INVALID_CATALOG");
        }

        catalog = data;
        return catalog;
    }

    function getCatalog() {
        return catalog.map(model => ({ ...model }));
    }

    function getModel(id) {
        return catalog.find(model =>
            model.id === id
        ) || null;
    }

    function getPurchasableModels() {
        return catalog.filter(model =>
            model.active && model.purchasable
        );
    }

    function getBookableModels() {
        return catalog.filter(model =>
            model.active && model.bookable
        );
    }

    /* COMPANY */

    function getCompany() {
        return read(KEYS.company, null);
    }

    function saveCompany(company) {
        return write(KEYS.company, company);
    }

    function updateCompany(changes) {
        return saveCompany({
            ...getCompany(),
            ...changes
        });
    }

    /* FLEET */

    function getFleet() {
        return read(KEYS.fleet, []);
    }

    function saveFleet(fleet) {
        return write(KEYS.fleet, fleet);
    }

    function getAircraft(id) {
        return getFleet().find(
            aircraft => aircraft.id === id
        ) || null;
    }

    function createAircraft(model, id, name, ordered) {
        return {
            id,
            modelId: model.id,
            model: model.name,
            name,
            status: ordered ? "ordered" : "available",
            location: ordered ? null : "DUS",
            homeBase: "DUS",
            flightHours: 0,
            totalDistance: 0,
            purchasePrice: model.purchasePrice,
            acquiredAt: iso(),
            deliveryAt: ordered
                ? iso(now() + model.deliveryDays * DAY)
                : null,
            maintenance: [],
            crew: {
                captain: null,
                firstOfficer: null,
                cabinCrew: []
            },
            simulated: true
        };
    }

    function createInitialFleet() {
        const model = getModel("g700");

        if (!model) {
            throw new Error("INITIAL_MODEL_MISSING");
        }

        return [
            "Sovereign",
            "Imperial",
            "Elysium",
            "Phantom",
            "Eternity"
        ].map((name, index) =>
            createAircraft(
                model,
                "AS-" + String(index + 1).padStart(3, "0"),
                name,
                false
            )
        );
    }

    function updateAircraft(id, changes) {
        const fleet = getFleet();

        const index = fleet.findIndex(
            aircraft => aircraft.id === id
        );

        if (index === -1) {
            throw new Error("AIRCRAFT_NOT_FOUND");
        }

        fleet[index] = {
            ...fleet[index],
            ...changes,
            id: fleet[index].id,
            modelId: fleet[index].modelId
        };

        saveFleet(fleet);

        return fleet[index];
    }

    function purchaseAircraft(modelId, quantity = 1) {
        const model = getModel(modelId);

        quantity = Number(quantity);

        if (!model || !model.active || !model.purchasable) {
            throw new Error("MODEL_NOT_AVAILABLE");
        }

        if (
            !Number.isInteger(quantity) ||
            quantity < 1 ||
            quantity > 20
        ) {
            throw new Error("INVALID_QUANTITY");
        }

        const total = model.purchasePrice * quantity;

        if (getCompany().balance < total) {
            throw new Error("INSUFFICIENT_FUNDS");
        }

        const fleet = getFleet();

        let nextNumber = Math.max(
            0,
            ...fleet.map(aircraft =>
                Number(aircraft.id.split("-")[1]) || 0
            )
        ) + 1;

        const aircraft = [];

        for (let i = 0; i < quantity; i++) {
            const id = "AS-" +
                String(nextNumber++).padStart(3, "0");

            aircraft.push(
                createAircraft(
                    model,
                    id,
                    model.model + " · " + id,
                    true
                )
            );
        }

        const reference = createId("AS-ACQ");

        addTransaction(
            "expense",
            total,
            quantity + " × " + model.name,
            reference,
            "acquisition"
        );

        saveFleet([...fleet, ...aircraft]);

        addActivity(
            "fleet",
            quantity + " × " + model.name + " bestellt",
            reference
        );

        return {
            reference,
            aircraft,
            total,
            deliveryDays: model.deliveryDays
        };
    }

    function processDeliveries(timestamp = now()) {
        const fleet = getFleet();
        let changed = false;

        fleet.forEach(aircraft => {
            if (
                aircraft.status === "ordered" &&
                aircraft.deliveryAt &&
                Date.parse(aircraft.deliveryAt) <= timestamp
            ) {
                aircraft.status = "available";
                aircraft.location = aircraft.homeBase;
                changed = true;

                addActivity(
                    "fleet",
                    aircraft.name + " ausgeliefert",
                    aircraft.id
                );
            }
        });

        if (changed) {
            saveFleet(fleet);
        }

        return fleet;
    }

    /* RESERVATIONS */

    function getRequests() {
        return read(KEYS.requests, []);
    }

    function saveRequests(requests) {
        return write(KEYS.requests, requests);
    }

    function getRequest(reference) {
        return getRequests().find(request =>
            request.reference === reference
        ) || null;
    }

    function addRequest(request) {
        const requests = getRequests();

        const record = {
            ...request,
            reference: request.reference || createId("AS-B"),
            status: "pending-local",
            createdAt: iso(),
            realCreatedAt: new Date().toISOString(),
            simulated: true
        };

        if (requests.some(item =>
            item.reference === record.reference
        )) {
            throw new Error("DUPLICATE_REFERENCE");
        }

        requests.push(record);
        saveRequests(requests);

        addActivity(
            "reservation",
            "Neue Kundenanfrage",
            record.reference
        );

        return record;
    }

    function updateRequest(reference, changes) {
        const requests = getRequests();

        const index = requests.findIndex(request =>
            request.reference === reference
        );

        if (index === -1) {
            throw new Error("REQUEST_NOT_FOUND");
        }

        requests[index] = {
            ...requests[index],
            ...changes,
            reference,
            updatedAt: iso()
        };

        saveRequests(requests);

        return requests[index];
    }

    function getPendingRequests() {
        return getRequests().filter(request =>
            ["pending-local", "pending"].includes(
                request.status
            )
        );
    }

    function getConfirmedRequests() {
        return getRequests().filter(request =>
            ["confirmed", "in-progress"].includes(
                request.status
            )
        );
    }

    function getMemberRequests(memberNumber) {
        return getRequests().filter(request =>
            request.memberNumber === memberNumber
        );
    }

    /* PRIVATE CIRCLE */

    function getTiers() {
        return TIERS.map(tier => ({ ...tier }));
    }

    function getTier(level) {
        return TIERS.find(tier =>
            tier.level === Number(level)
        ) || null;
    }

    function getMembers() {
        return read(KEYS.members, []);
    }

    function saveMembers(members) {
        return write(KEYS.members, members);
    }

    function getMember(number) {
        return getMembers().find(member =>
            member.number === String(number)
        ) || null;
    }

    function saveMember(member) {
        const members = getMembers();

        const index = members.findIndex(item =>
            item.number === member.number
        );

        if (index === -1) {
            members.push(member);
        } else {
            members[index] = {
                ...members[index],
                ...member
            };
        }

        saveMembers(members);

        return member;
    }

    function createMemberNumber(level, members) {
        let number;

        do {
            number = String(
                Math.floor(
                    100000000 + Math.random() * 900000000
                )
            ) + level;

        } while (members.some(member =>
            member.number === number
        ));

        return number;
    }

    function seedMembers(existing = []) {
        const members = [...existing];

        TIERS.forEach(tier => {
            const count = members.filter(member =>
                member.level === tier.level &&
                member.status === "active"
            ).length;

            const missing = Math.max(
                0,
                tier.initial - count
            );

            for (let i = 0; i < missing; i++) {
                const number = createMemberNumber(
                    tier.level,
                    members
                );

                const offset = Math.floor(
                    i * 365 / Math.max(1, missing)
                ) + 1;

                members.push({
                    number,
                    name: "Private Member " +
                        number.slice(0, 6),
                    level: tier.level,
                    membership: tier.name,
                    annualFee: tier.fee,
                    discount: tier.discount,
                    status: "active",
                    joinedAt: iso(now() - 365 * DAY),
                    nextRenewalAt: iso(now() + offset * DAY),
                    totalFlightSpend: 0,
                    completedFlights: 0,
                    loyalty: 100,
                    classified: tier.level === 5,
                    simulated: true
                });
            }
        });

        return members;
    }

    function getMembershipOverview() {
        const members = getMembers().filter(member =>
            member.status === "active"
        );

        const tiers = TIERS.map(tier => {
            const active = members.filter(member =>
                member.level === tier.level
            );

            return {
                ...tier,
                members: active.length,
                available: Math.max(
                    0,
                    tier.limit - active.length
                ),
                annualRevenue: active.reduce(
                    (total, member) =>
                        total + Number(
                            member.annualFee || tier.fee
                        ),
                    0
                )
            };
        });

        return {
            totalMembers: members.length,
            maximumMembers: TIERS.reduce(
                (total, tier) => total + tier.limit,
                0
            ),
            annualRevenue: tiers.reduce(
                (total, tier) =>
                    total + tier.annualRevenue,
                0
            ),
            tiers
        };
    }

    function admitMember(candidate, level, approved = false) {
        const tier = getTier(level);

        if (!tier) {
            throw new Error("INVALID_MEMBERSHIP");
        }

        if (tier.level >= 4 && !approved) {
            throw new Error("EXECUTIVE_APPROVAL_REQUIRED");
        }

        const members = getMembers();

        const count = members.filter(member =>
            member.level === tier.level &&
            member.status === "active"
        ).length;

        if (count >= tier.limit) {
            throw new Error("MEMBERSHIP_FULL");
        }

        const number = createMemberNumber(
            tier.level,
            members
        );

        const member = {
            number,
            name: String(
                candidate.name || "Private Member"
            ),
            country: candidate.country || "",
            level: tier.level,
            membership: tier.name,
            annualFee: tier.fee,
            discount: tier.discount,
            status: "active",
            joinedAt: iso(),
            nextRenewalAt: iso(nextYear(now())),
            totalFlightSpend: 0,
            completedFlights: 0,
            loyalty: 100,
            classified: tier.level === 5,
            simulated: true
        };

        addTransaction(
            "income",
            tier.fee,
            "Neue Mitgliedschaft · " + tier.name,
            "AS-MEMBER-" + number,
            "membership"
        );

        members.push(member);
        saveMembers(members);

        addActivity(
            "membership",
            "Neues " + tier.name + " Mitglied",
            number
        );

        return member;
    }

    function processMembershipRenewals(timestamp = now()) {
        const members = getMembers();

        const existing = new Set(
            getTransactions()
                .filter(item => item.type === "income")
                .map(item => item.reference)
        );

        let count = 0;
        let income = 0;
        let changed = false;

        members.forEach(member => {
            if (member.status !== "active") {
                return;
            }

            let due = Date.parse(member.nextRenewalAt);
            let safety = 0;

            while (
                Number.isFinite(due) &&
                due <= timestamp &&
                safety < 100
            ) {
                const tier = getTier(member.level);

                if (!tier) {
                    break;
                }

                const fee = Number(
                    member.annualFee || tier.fee
                );

                const reference =
                    "AS-RENEW-" + member.number +
                    "-" + iso(due).slice(0, 10);

                if (!existing.has(reference)) {
                    addTransaction(
                        "income",
                        fee,
                        "Verlängerung · " + tier.name,
                        reference,
                        "membership",
                        due
                    );

                    existing.add(reference);

                    count++;
                    income += fee;
                }

                due = nextYear(due);
                member.nextRenewalAt = iso(due);
                changed = true;
                safety++;
            }
        });

        if (changed) {
            saveMembers(members);
        }

        if (count > 0) {
            addActivity(
                "finance",
                count + " Mitgliedschaften verlängert"
            );
        }

        return { count, income };
    }

    /* FINANCIAL AFFAIRS */

    function getTransactions() {
        return read(KEYS.transactions, []);
    }

    function addTransaction(
        type,
        amount,
        description,
        reference = null,
        category = "general",
        timestamp = now()
    ) {
        amount = Number(amount);

        if (!Number.isFinite(amount) || amount <= 0) {
            throw new Error("INVALID_AMOUNT");
        }

        if (!["income", "expense"].includes(type)) {
            throw new Error("INVALID_TRANSACTION_TYPE");
        }

        const company = getCompany();
        const transactions = getTransactions();

        if (!company) {
            throw new Error("COMPANY_NOT_INITIALIZED");
        }

        if (reference && transactions.some(item =>
            item.reference === reference &&
            item.type === type
        )) {
            throw new Error("DUPLICATE_TRANSACTION");
        }

        if (
            type === "expense" &&
            company.balance < amount
        ) {
            throw new Error("INSUFFICIENT_FUNDS");
        }

        const transaction = {
            id: createId("AS-T"),
            type,
            amount,
            description,
            reference,
            category,
            createdAt: iso(timestamp),
            realCreatedAt: new Date().toISOString(),
            currency: "EUR",
            simulated: true
        };

        if (type === "income") {
            company.balance += amount;
            company.totalIncome += amount;
        } else {
            company.balance -= amount;
            company.totalExpenses += amount;
        }

        transactions.push(transaction);

        write(KEYS.transactions, transactions);
        saveCompany(company);

        return transaction;
    }

    function getFinancialOverview() {
        const company = getCompany();
        const fleet = getFleet();
        const transactions = getTransactions();
        const membership = getMembershipOverview();

        const fleetValue = fleet.reduce(
            (total, aircraft) =>
                total + Number(aircraft.purchasePrice || 0),
            0
        );

        const membershipIncome = transactions
            .filter(item =>
                item.type === "income" &&
                item.category === "membership"
            )
            .reduce(
                (total, item) => total + item.amount,
                0
            );

        const flightIncome = transactions
            .filter(item =>
                item.type === "income" &&
                item.category === "flight"
            )
            .reduce(
                (total, item) => total + item.amount,
                0
            );

        const confirmedVolume = getConfirmedRequests()
            .reduce(
                (total, request) =>
                    total + Number(request.finalPrice || 0),
                0
            );

        return {
            balance: company.balance,
            fleetValue,
            assets: company.balance + fleetValue,
            liabilities: company.liabilities,
            netAssets:
                company.balance +
                fleetValue -
                company.liabilities,
            income: company.totalIncome,
            expenses: company.totalExpenses,
            cashFlow:
                company.totalIncome -
                company.totalExpenses,
            membershipIncome,
            flightIncome,
            annualMembershipRevenue:
                membership.annualRevenue,
            confirmedVolume,
            satisfaction: company.satisfaction,
            reputation: company.reputation,
            exclusivity: company.exclusivity,
            members: membership.totalMembers
        };
    }

    /* EXECUTIVE AFFAIRS */

    function getDecisions() {
        return read(KEYS.decisions, []);
    }

    function saveDecisions(decisions) {
        return write(KEYS.decisions, decisions);
    }

    function addDecision(decision) {
        const decisions = getDecisions();

        const record = {
            ...decision,
            reference:
                decision.reference || createId("AS-EX"),
            status: "pending",
            createdAt: iso(),
            simulated: true
        };

        decisions.unshift(record);
        saveDecisions(decisions);

        addActivity(
            "executive",
            "Vertrauliche Entscheidung erforderlich",
            record.reference
        );

        return record;
    }

    function updateDecision(reference, changes) {
        const decisions = getDecisions();

        const index = decisions.findIndex(item =>
            item.reference === reference
        );

        if (index === -1) {
            throw new Error("DECISION_NOT_FOUND");
        }

        decisions[index] = {
            ...decisions[index],
            ...changes,
            reference,
            updatedAt: iso()
        };

        saveDecisions(decisions);

        return decisions[index];
    }

    function getPendingDecisions() {
        return getDecisions().filter(item =>
            item.status === "pending"
        );
    }

    /* SIMULATION */

    function getSimulation() {
        const defaults = {
            enabled: true,
            minimumInterval: 60000,
            maximumInterval: 120000,
            demand: 1,
            offlineGeneration: true,
            offlineProtection: true,
            maximumOfflineRequests: 30,
            lastGeneratedAt: Date.now(),
            nextRequestAt: null,
            generatedCount: 0,
            probabilities: {
                1: 40,
                2: 30,
                3: 20,
                4: 9,
                5: 1
            }
        };

        return {
            ...defaults,
            ...read(KEYS.simulation, {}),
            offlineProtection: true
        };
    }

    function saveSimulation(settings) {
        return write(KEYS.simulation, {
            ...settings,
            offlineProtection: true
        });
    }

    /* ACTIVITY LOG */

    function getActivity() {
        return read(KEYS.activity, []);
    }

    function addActivity(type, message, reference = null) {
        const activity = getActivity();

        activity.unshift({
            id: createId("AS-A"),
            type,
            message,
            reference,
            createdAt: iso()
        });

        write(
            KEYS.activity,
            activity.slice(0, 500)
        );
    }

    /* INITIALIZATION AND MIGRATION */

    async function initialize() {
        await loadCatalog();

        const version = read(KEYS.version, 0);

        let company = getCompany();

        if (!company) {
            company = {
                name: "ALTITUDE SOCIETY",
                founded: 2026,
                currency: "EUR",
                initialBalance: START_CAPITAL,
                balance: START_CAPITAL,
                liabilities: 0,
                totalIncome: 0,
                totalExpenses: 0,
                satisfaction: 100,
                reputation: 95,
                exclusivity: 98,
                createdAt: iso(),
                simulated: true
            };

            saveCompany(company);

        } else if (version < VERSION) {
            const oldCapital = Number(
                company.initialBalance || 250000000
            );

            company.balance += START_CAPITAL - oldCapital;
            company.initialBalance = START_CAPITAL;
            company.reputation = company.reputation ?? 95;
            company.exclusivity = company.exclusivity ?? 98;

            saveCompany(company);
        }

        if (localStorage.getItem(KEYS.fleet) === null) {
            saveFleet(createInitialFleet());
        }

        if (localStorage.getItem(KEYS.requests) === null) {
            saveRequests([]);
        }

        if (localStorage.getItem(KEYS.transactions) === null) {
            write(KEYS.transactions, []);
        }

        if (version < VERSION) {
            saveMembers(seedMembers(getMembers()));
        }

        if (localStorage.getItem(KEYS.simulation) === null) {
            saveSimulation(getSimulation());
        }

        if (localStorage.getItem(KEYS.decisions) === null) {
            saveDecisions([]);
        }

        if (localStorage.getItem(KEYS.activity) === null) {
            addActivity(
                "company",
                "The Directorate initialized"
            );
        }

        write(KEYS.version, VERSION);

        return {
            company: getCompany(),
            fleet: getFleet(),
            catalog: getCatalog(),
            requests: getRequests(),
            membership: getMembershipOverview(),
            finances: getFinancialOverview()
        };
    }

    window.AltitudeDatabase = {
        initialize,
        now,
        iso,
        createId,

        loadCatalog,
        getCatalog,
        getModel,
        getPurchasableModels,
        getBookableModels,

        getCompany,
        saveCompany,
        updateCompany,

        getFleet,
        saveFleet,
        getAircraft,
        updateAircraft,
        purchaseAircraft,
        processDeliveries,

        getRequests,
        saveRequests,
        getRequest,
        addRequest,
        updateRequest,
        getPendingRequests,
        getConfirmedRequests,
        getMemberRequests,

        getTiers,
        getTier,
        getMembers,
        saveMembers,
        getMember,
        saveMember,
        getMembershipOverview,
        admitMember,
        processMembershipRenewals,

        getTransactions,
        addTransaction,
        getFinancialOverview,

        getDecisions,
        saveDecisions,
        addDecision,
        updateDecision,
        getPendingDecisions,

        getSimulation,
        saveSimulation,

        getActivity,
        addActivity
    };

})();
