
(function () {

    "use strict";

    const DAY = 86400000;
    const HOUR = 3600000;
    const MINUTE = 60000;

    let airports = [];

    function db() {
        return window.AltitudeDatabase;
    }

    function clock() {
        return window.AltitudeClock;
    }

    function now() {
        return clock().now();
    }

    function iso(timestamp) {
        return new Date(timestamp).toISOString();
    }

    async function initialize() {

        const response = await fetch(
            "airports.json",
            { cache: "no-cache" }
        );

        if (!response.ok) {
            throw new Error("AIRPORTS_UNAVAILABLE");
        }

        airports = await response.json();

        if (!Array.isArray(airports)) {
            throw new Error("INVALID_AIRPORT_DATA");
        }

        return true;

    }

    /* AIRPORTS AND DISTANCES */

    function getAirport(code) {

        return airports.find(airport =>
            airport.iata === code ||
            airport.icao === code
        ) || null;

    }

    function distance(from, to) {

        if (from === to) {
            return 0;
        }

        const a = getAirport(from);
        const b = getAirport(to);

        if (!a || !b) {
            throw new Error("UNKNOWN_AIRPORT");
        }

        const rad = value =>
            value * Math.PI / 180;

        const latitude = rad(b.lat - a.lat);
        const longitude = rad(b.lon - a.lon);

        const h =
            Math.sin(latitude / 2) ** 2 +
            Math.cos(rad(a.lat)) *
            Math.cos(rad(b.lat)) *
            Math.sin(longitude / 2) ** 2;

        return Math.round(
            6371 * 2 *
            Math.asin(Math.sqrt(Math.min(1, h)))
        );

    }

    /* NORMALIZE EXISTING BOOKINGS */

    function normalizeRequest(request) {

        const model = db().getModel(
            request.modelId || "g700"
        );

        if (!model) {
            throw new Error("MODEL_NOT_FOUND");
        }

        if (
            !request.departureAirport ||
            !request.destinationAirport
        ) {
            throw new Error("AIRPORT_DETAILS_REQUIRED");
        }

        if (
            request.departureAirport ===
            request.destinationAirport
        ) {
            throw new Error("INVALID_ROUTE");
        }

        const kilometers = distance(
            request.departureAirport,
            request.destinationAirport
        );

        if (kilometers > model.rangeKm * 0.94) {
            throw new Error("ROUTE_OUT_OF_RANGE");
        }

        const passengers = Number(request.passengers);

        if (
            !Number.isInteger(passengers) ||
            passengers < 1 ||
            passengers > model.passengers
        ) {
            throw new Error("INVALID_PASSENGERS");
        }

        const flightHours =
            kilometers / model.cruiseSpeed + 0.5;

        const roundtrip =
            request.tripType === "roundtrip";

        const departure = Date.parse(
            request.departureAt ||
            (
                request.date + "T" +
                (request.time || "10:00") +
                ":00Z"
            )
        );

        const arrival =
            departure + flightHours * HOUR;

        const returnDeparture = roundtrip
            ? Date.parse(
                request.returnDepartureAt ||
                (
                    request.returnDate + "T" +
                    (request.returnTime || "10:00") +
                    ":00Z"
                )
            )
            : null;

        if (
            !Number.isFinite(departure) ||
            (
                roundtrip &&
                (
                    !Number.isFinite(returnDeparture) ||
                    returnDeparture <= arrival
                )
            )
        ) {
            throw new Error("INVALID_TRAVEL_PERIOD");
        }

        const returnArrival = roundtrip
            ? returnDeparture + flightHours * HOUR
            : null;

        const end = returnArrival || arrival;

        const durationDays = Math.max(
            1,
            Math.ceil((end - departure) / DAY)
        );

        const totalFlightHours =
            flightHours * (roundtrip ? 2 : 1);

        const extras = Math.max(
            0,
            Number(request.extrasPrice) || 0
        );

        const estimatedOperatingCost = Math.round(

            totalFlightHours *
            model.operatingCostPerHour +

            durationDays * 1500 +

            extras * 0.55

        );

        return {

            ...request,

            modelId: model.id,

            aircraft: model.name,

            departureAt: iso(departure),

            arrivalAt: iso(arrival),

            returnDepartureAt: roundtrip
                ? iso(returnDeparture)
                : null,

            returnArrivalAt: roundtrip
                ? iso(returnArrival)
                : null,

            travelStart: iso(departure),

            travelEnd: iso(end),

            durationDays,

            flightHours,

            totalFlightHours,

            distancePerLeg: kilometers,

            distance: kilometers *
                (roundtrip ? 2 : 1),

            estimatedOperatingCost

        };

    }

    /* FLEET CALENDAR */

    function getCalendar(aircraftId) {

        return db().getRequests()
            .filter(request =>
                request.assignedAircraft === aircraftId &&
                [
                    "confirmed",
                    "in-progress",
                    "completed"
                ].includes(request.status)
            )
            .sort((a, b) =>
                Date.parse(a.travelStart) -
                Date.parse(b.travelStart)
            );

    }

    function getEndLocation(request) {

        return request.tripType === "roundtrip"
            ? request.departureAirport
            : request.destinationAirport;

    }

    function repositionHours(from, to, model) {

        if (from === to) {
            return 0;
        }

        return distance(from, to) /
            model.cruiseSpeed + 0.5;

    }

    function checkAvailability(aircraft, request) {

        const model = db().getModel(
            aircraft.modelId
        );

        if (
            !model ||
            aircraft.modelId !== request.modelId ||
            ["sold", "retired", "maintenance"]
                .includes(aircraft.status)
        ) {
            return {
                available: false,
                reason: "AIRCRAFT_UNAVAILABLE"
            };
        }

        const start = Date.parse(request.travelStart);
        const end = Date.parse(request.travelEnd);

        const preparation =
            Number(model.preparationMinutes || 120)
            * MINUTE;

        if (start <= now()) {
            return {
                available: false,
                reason: "DEPARTURE_IN_PAST"
            };
        }

        let availableFrom = now();

        let location =
            aircraft.location || aircraft.homeBase;

        if (aircraft.status === "ordered") {

            const delivery = Date.parse(
                aircraft.deliveryAt
            );

            if (!Number.isFinite(delivery)) {
                return {
                    available: false,
                    reason: "DELIVERY_UNKNOWN"
                };
            }

            availableFrom = Math.max(
                availableFrom,
                delivery
            );

        }

        const calendar = getCalendar(aircraft.id)
            .filter(item =>
                item.reference !== request.reference &&
                item.status !== "completed"
            );

        let nextBooking = null;

        for (const booking of calendar) {

            const bookingStart = Date.parse(
                booking.travelStart
            );

            const bookingEnd = Date.parse(
                booking.travelEnd
            );

            const occupiedFrom = Date.parse(
                booking.occupiedFrom ||
                booking.travelStart
            );

            const occupiedUntil = Date.parse(
                booking.occupiedUntil ||
                booking.travelEnd
            );

            if (
                start < occupiedUntil &&
                end > occupiedFrom
            ) {
                return {
                    available: false,
                    reason: "BOOKING_CONFLICT",
                    conflict: booking.reference
                };
            }

            if (bookingEnd <= start) {

                availableFrom = Math.max(
                    availableFrom,
                    occupiedUntil
                );

                location = getEndLocation(booking);

            } else if (
                bookingStart >= end &&
                !nextBooking
            ) {

                nextBooking = booking;

            }

        }

        const positioningHours = repositionHours(
            location,
            request.departureAirport,
            model
        );

        const occupiedFrom =
            start -
            positioningHours * HOUR -
            preparation;

        const occupiedUntil = end + preparation;

        if (occupiedFrom < availableFrom) {

            return {
                available: false,
                reason: "POSITIONING_TIME_REQUIRED"
            };

        }

        if (nextBooking) {

            /*
             * Existing positioning plans remain fixed.
             * A new trip must return to the location
             * expected by the following reservation.
             */

            const expectedLocation =
                nextBooking.positioningFrom ||
                nextBooking.departureAirport;

            if (
                getEndLocation(request) !==
                expectedLocation
            ) {
                return {
                    available: false,
                    reason: "NEXT_POSITIONING_CONFLICT"
                };
            }

            const nextStart = Date.parse(
                nextBooking.occupiedFrom ||
                nextBooking.travelStart
            );

            if (occupiedUntil > nextStart) {

                return {
                    available: false,
                    reason: "NEXT_BOOKING_CONFLICT"
                };

            }

        }

        const maintenance = aircraft.maintenance || [];

        for (const period of maintenance) {

            if (
                occupiedFrom < Date.parse(period.end) &&
                occupiedUntil > Date.parse(period.start)
            ) {

                return {
                    available: false,
                    reason: "MAINTENANCE_CONFLICT"
                };

            }

        }

        return {

            available: true,

            aircraftId: aircraft.id,

            aircraftName: aircraft.name,

            positioningFrom: location,

            positioningHours,

            positioningDistance: distance(
                location,
                request.departureAirport
            ),

            positioningCost: Math.round(
                positioningHours *
                model.operatingCostPerHour
            ),

            occupiedFrom: iso(occupiedFrom),

            occupiedUntil: iso(occupiedUntil)

        };

    }

    function getAvailableAircraft(reference) {

        const original = db().getRequest(reference);

        if (!original) {
            throw new Error("REQUEST_NOT_FOUND");
        }

        const request = normalizeRequest(original);

        return db().getFleet()
            .filter(aircraft =>
                aircraft.modelId === request.modelId
            )
            .map(aircraft => ({

                ...aircraft,

                availability: checkAvailability(
                    aircraft,
                    request
                )

            }))
            .filter(aircraft =>
                aircraft.availability.available
            )
            .sort((a, b) =>
                a.availability.positioningCost -
                b.availability.positioningCost
            );

    }

    /* CONFIRM OR REJECT */

    function confirmRequest(reference, aircraftId) {

        const original = db().getRequest(reference);

        if (!original) {
            throw new Error("REQUEST_NOT_FOUND");
        }

        if (
            !["pending", "pending-local"]
                .includes(original.status)
        ) {
            throw new Error("REQUEST_ALREADY_PROCESSED");
        }

        const request = normalizeRequest(original);

        const aircraft = db().getAircraft(aircraftId);

        if (!aircraft) {
            throw new Error("AIRCRAFT_NOT_FOUND");
        }

        const availability = checkAvailability(
            aircraft,
            request
        );

        if (!availability.available) {
            throw new Error(availability.reason);
        }

        const finalPrice = Number(request.finalPrice);

        if (
            !Number.isFinite(finalPrice) ||
            finalPrice <= 0
        ) {
            throw new Error("INVALID_BOOKING_PRICE");
        }

        const totalCost =
            request.estimatedOperatingCost +
            availability.positioningCost;

        const record = db().updateRequest(reference, {

            ...request,

            status: "confirmed",

            assignedAircraft: aircraft.id,

            assignedAircraftName: aircraft.name,

            confirmedAt: iso(now()),

            positioningFrom:
                availability.positioningFrom,

            positioningHours:
                availability.positioningHours,

            positioningDistance:
                availability.positioningDistance,

            positioningCost:
                availability.positioningCost,

            occupiedFrom:
                availability.occupiedFrom,

            occupiedUntil:
                availability.occupiedUntil,

            estimatedOperatingCost: totalCost,

            estimatedProfit: finalPrice - totalCost,

            paymentStatus: "pending-completion"

        });

        db().addActivity(
            "reservation",
            "Reise bestätigt · " + aircraft.name,
            reference
        );

        return record;

    }

    function rejectRequest(reference, reason = "") {

        const request = db().getRequest(reference);

        if (!request) {
            throw new Error("REQUEST_NOT_FOUND");
        }

        if (
            !["pending", "pending-local"]
                .includes(request.status)
        ) {
            throw new Error("REQUEST_ALREADY_PROCESSED");
        }

        const result = db().updateRequest(reference, {

            status: "rejected",

            rejectionReason: reason,

            rejectedAt: iso(now())

        });

        db().addActivity(
            "reservation",
            "Anfrage abgelehnt",
            reference
        );

        return result;

    }

    /* FINANCIAL SETTLEMENT */

    function transactionExists(reference, type) {

        return db().getTransactions().some(item =>
            item.reference === reference &&
            item.type === type
        );

    }

    function completeRequest(
        reference,
        timestamp = now(),
        offline = false
    ) {

        const request = db().getRequest(reference);

        if (!request) {
            throw new Error("REQUEST_NOT_FOUND");
        }

        if (request.status === "completed") {
            return request;
        }

        if (
            !["confirmed", "in-progress"]
                .includes(request.status)
        ) {
            throw new Error("INVALID_BOOKING_STATUS");
        }

        if (timestamp < Date.parse(request.travelEnd)) {
            throw new Error("TRAVEL_NOT_FINISHED");
        }

        const revenue = Number(request.finalPrice);

        const cost = Number(
            request.estimatedOperatingCost
        );

        if (
            !Number.isFinite(revenue) ||
            revenue <= 0 ||
            !Number.isFinite(cost) ||
            cost < 0
        ) {
            throw new Error("INVALID_SETTLEMENT");
        }

        const end = Date.parse(request.travelEnd);

        const incomeReference =
            reference + "-REVENUE";

        const expenseReference =
            reference + "-OPERATIONS";

        if (!transactionExists(
            incomeReference,
            "income"
        )) {

            db().addTransaction(

                "income",

                revenue,

                "Abgeschlossene Reise · " +
                    request.departure + " → " +
                    request.destination,

                incomeReference,

                "flight",

                end

            );

        }

        if (
            cost > 0 &&
            !transactionExists(
                expenseReference,
                "expense"
            )
        ) {

            db().addTransaction(

                "expense",

                cost,

                "Betriebskosten · " +
                    request.assignedAircraftName,

                expenseReference,

                "operations",

                end

            );

        }

        const aircraft = db().getAircraft(
            request.assignedAircraft
        );

        if (aircraft) {

            const completed =
                aircraft.completedReservations || [];

            if (!completed.includes(reference)) {

                db().updateAircraft(aircraft.id, {

                    location: getEndLocation(request),

                    flightHours:
                        Number(aircraft.flightHours || 0) +
                        Number(request.totalFlightHours || 0) +
                        Number(request.positioningHours || 0),

                    totalDistance:
                        Number(aircraft.totalDistance || 0) +
                        Number(request.distance || 0) +
                        Number(request.positioningDistance || 0),

                    completedReservations: [
                        ...completed,
                        reference
                    ]

                });

            }

        }

        const member = db().getMember(
            request.memberNumber
        );

        if (member) {

            const completed =
                member.completedReservations || [];

            if (!completed.includes(reference)) {

                db().saveMember({

                    ...member,

                    completedFlights:
                        Number(member.completedFlights || 0) +
                        (
                            request.tripType === "roundtrip"
                                ? 2
                                : 1
                        ),

                    totalFlightSpend:
                        Number(member.totalFlightSpend || 0) +
                        revenue,

                    completedReservations: [
                        ...completed,
                        reference
                    ]

                });

            }

        }

        const result = db().updateRequest(reference, {

            status: "completed",

            completedAt: iso(end),

            paymentStatus: "paid-simulated",

            actualRevenue: revenue,

            actualOperatingCost: cost,

            actualProfit: revenue - cost,

            completedOffline: offline

        });

        db().addActivity(
            "reservation",
            "Reise erfolgreich abgeschlossen",
            reference
        );

        return result;

    }

    /* AIRCRAFT LIVE STATUS */

    function updateFleetStatus(timestamp = now()) {

        const fleet = db().getFleet();

        const requests = db().getRequests();

        let changed = false;

        fleet.forEach(aircraft => {

            if (
                ["ordered", "sold", "retired"]
                    .includes(aircraft.status)
            ) {
                return;
            }

            const activeMaintenance =
                (aircraft.maintenance || [])
                    .some(period =>
                        timestamp >= Date.parse(period.start) &&
                        timestamp < Date.parse(period.end)
                    );

            const active = requests.find(request =>

                request.assignedAircraft === aircraft.id &&

                [
                    "confirmed",
                    "in-progress",
                    "completed"
                ].includes(request.status) &&

                timestamp >= Date.parse(
                    request.occupiedFrom ||
                    request.travelStart
                ) &&

                timestamp < Date.parse(
                    request.occupiedUntil ||
                    request.travelEnd
                )

            );

            let status = "available";
            let location = aircraft.location;

            if (activeMaintenance) {

                status = "maintenance";

            } else if (active) {

                const departure = Date.parse(
                    active.departureAt
                );

                const arrival = Date.parse(
                    active.arrivalAt
                );

                const end = Date.parse(
                    active.travelEnd
                );

                if (timestamp < departure) {

                    status = "preparing";

                } else if (timestamp >= end) {

                    status = "preparing";

                    location = getEndLocation(active);

                } else if (timestamp < arrival) {

                    status = "in-flight";

                    location = null;

                } else if (
                    active.tripType === "roundtrip" &&
                    timestamp < Date.parse(
                        active.returnDepartureAt
                    )
                ) {

                    status = "at-destination";

                    location = active.destinationAirport;

                } else {

                    status = "in-flight";

                    location = null;

                }

            }

            if (
                aircraft.status !== status ||
                aircraft.location !== location
            ) {

                aircraft.status = status;
                aircraft.location = location;

                changed = true;

            }

        });

        if (changed) {
            db().saveFleet(fleet);
        }

        return fleet;

    }

    /* PROCESS SIMULATED TIME */

    function processUntil(
        timestamp = now(),
        offline = false
    ) {

        db().processDeliveries(timestamp);

        const requests = db().getRequests()
            .filter(request =>
                ["confirmed", "in-progress"]
                    .includes(request.status)
            )
            .sort((a, b) =>
                Date.parse(a.travelEnd) -
                Date.parse(b.travelEnd)
            );

        const completed = [];

        for (const request of requests) {

            const departure = Date.parse(
                request.departureAt
            );

            const end = Date.parse(
                request.travelEnd
            );

            if (end <= timestamp) {

                completed.push(
                    completeRequest(
                        request.reference,
                        timestamp,
                        offline
                    )
                );

            } else if (
                departure <= timestamp &&
                request.status === "confirmed"
            ) {

                db().updateRequest(
                    request.reference,
                    {
                        status: "in-progress",
                        startedAt: iso(departure)
                    }
                );

            }

        }

        updateFleetStatus(timestamp);

        return {

            completed: completed.length,

            revenue: completed.reduce(
                (total, request) =>
                    total + request.actualRevenue,
                0
            ),

            expenses: completed.reduce(
                (total, request) =>
                    total + request.actualOperatingCost,
                0
            ),

            offline

        };

    }

    /* SCHEDULED MAINTENANCE */

    function scheduleMaintenance(
        aircraftId,
        start,
        durationDays = 2
    ) {

        const aircraft = db().getAircraft(aircraftId);

        if (!aircraft) {
            throw new Error("AIRCRAFT_NOT_FOUND");
        }

        const startTime = typeof start === "number"
            ? start
            : Date.parse(start);

        durationDays = Number(durationDays);

        if (
            !Number.isFinite(startTime) ||
            startTime < now() ||
            !Number.isFinite(durationDays) ||
            durationDays <= 0 ||
            durationDays > 30
        ) {
            throw new Error("INVALID_MAINTENANCE_PERIOD");
        }

        const endTime =
            startTime + durationDays * DAY;

        const conflict = getCalendar(aircraftId)
            .some(request =>

                request.status !== "completed" &&

                startTime < Date.parse(
                    request.occupiedUntil ||
                    request.travelEnd
                ) &&

                endTime > Date.parse(
                    request.occupiedFrom ||
                    request.travelStart
                )

            );

        if (conflict) {
            throw new Error("MAINTENANCE_BOOKING_CONFLICT");
        }

        const existing = aircraft.maintenance || [];

        if (existing.some(period =>
            startTime < Date.parse(period.end) &&
            endTime > Date.parse(period.start)
        )) {
            throw new Error("MAINTENANCE_ALREADY_SCHEDULED");
        }

        const record = {

            id: db().createId("AS-MNT"),

            start: iso(startTime),

            end: iso(endTime),

            type: "scheduled"

        };

        db().updateAircraft(aircraftId, {

            maintenance: [
                ...existing,
                record
            ]

        });

        db().addActivity(
            "fleet",
            "Wartung geplant · " + aircraft.name,
            record.id
        );

        return record;

    }

    /* EXECUTIVE OVERVIEW */

    function getOverview() {

        const fleet = db().getFleet();

        const requests = db().getRequests();

        const count = status =>
            fleet.filter(aircraft =>
                aircraft.status === status
            ).length;

        const activeFleet = fleet.filter(aircraft =>
            !["sold", "retired", "ordered"]
                .includes(aircraft.status)
        );

        const available = count("available");

        return {

            totalAircraft: activeFleet.length,

            available,

            inFlight: count("in-flight"),

            atDestination: count("at-destination"),

            preparing: count("preparing"),

            maintenance: count("maintenance"),

            ordered: count("ordered"),

            utilization: activeFleet.length
                ? Math.round(
                    (activeFleet.length - available) /
                    activeFleet.length * 100
                )
                : 0,

            pendingRequests:
                db().getPendingRequests().length,

            confirmedRequests:
                requests.filter(request =>
                    request.status === "confirmed"
                ).length,

            activeJourneys:
                requests.filter(request =>
                    request.status === "in-progress"
                ).length,

            completedJourneys:
                requests.filter(request =>
                    request.status === "completed"
                ).length

        };

    }

    window.AltitudeOperations = {

        initialize,

        getAirport,
        distance,

        normalizeRequest,

        getCalendar,
        checkAvailability,
        getAvailableAircraft,

        confirmRequest,
        rejectRequest,
        completeRequest,

        updateFleetStatus,
        processUntil,

        scheduleMaintenance,

        getOverview

    };

})();
