
/* ==========================================
   GCET BUS FINDER
   BUS 07 + BUS 29
   Loads routes from bus-data.json
========================================== */


/* ==========================================
   1. INITIALIZE THE MAP
========================================== */

const map = L.map("map").setView(
    [17.3850, 78.4867],
    11
);

L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        maxZoom: 19,
        attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }
).addTo(map);


/* ==========================================
   2. WEBSITE VARIABLES
========================================== */

let buses = [];
let selectedLocation = null;
let homeMarker = null;
let routeLines = [];
let lastSearchTime = 0;

const stopMarkers = new Map();

const locationInput =
    document.getElementById("locationInput");

const searchBtn =
    document.getElementById("searchBtn");

const statusMessage =
    document.getElementById("statusMessage");

const resultsContainer =
    document.getElementById("resultsContainer");

const selectedLocationText =
    document.getElementById("selectedLocationText");


/* ==========================================
   3. MAP MARKER DESIGNS
========================================== */

const stopIcon = L.divIcon({
    className: "",
    html: '<div class="stop-marker">🚌</div>',
    iconSize: [38, 38],
    iconAnchor: [19, 19]
});

const homeIcon = L.divIcon({
    className: "",
    html: '<div class="home-marker">📍</div>',
    iconSize: [38, 38],
    iconAnchor: [19, 34]
});


/* ==========================================
   4. STATUS MESSAGE
========================================== */

function showStatus(message, type = "") {

    statusMessage.textContent = message;
    statusMessage.className = "status-message";

    if (type) {
        statusMessage.classList.add(type);
    }

}


/* ==========================================
   5. LOAD BUS DATABASE

   Reads Bus 07 and Bus 29 from JSON.
========================================== */

async function loadBusData() {

    showStatus("Loading bus route information...");

    try {

        const response = await fetch("bus-data.json");

        if (!response.ok) {
            throw new Error("Could not load bus-data.json");
        }

        const data = await response.json();

        if (!Array.isArray(data.buses)) {
            throw new Error("Invalid bus database format.");
        }

        buses = data.buses.map(function(bus) {

            const validStops = Array.isArray(bus.stops)
                ? bus.stops.filter(function(stop) {

                    const latitude = Number(stop.latitude);
                    const longitude = Number(stop.longitude);

                    return (
                        Number.isFinite(latitude) &&
                        Number.isFinite(longitude) &&
                        latitude >= -90 &&
                        latitude <= 90 &&
                        longitude >= -180 &&
                        longitude <= 180
                    );

                }).map(function(stop) {

                    return {
                        ...stop,
                        latitude: Number(stop.latitude),
                        longitude: Number(stop.longitude),
                        order: Number(stop.order)
                    };

                })
                : [];

            return {
                ...bus,
                stops: validStops
            };

        });

        buses = buses.filter(function(bus) {
            return bus.stops.length > 0;
        });

        if (buses.length === 0) {
            throw new Error("No valid bus stops were found.");
        }

        displayAllBusStops();

        showStatus(
            "Bus database loaded successfully. " +
            buses.length + " bus routes are available.",
            "success"
        );

        console.log("Loaded buses:", buses);

    }

    catch (error) {

        console.error(error);

        showStatus(
            "Unable to load bus data. Check bus-data.json and run the website using Live Server.",
            "error"
        );

    }

}


/* ==========================================
   6. DISPLAY ALL BUS STOPS ON THE MAP
========================================== */

function displayAllBusStops() {

    const allCoordinates = [];

    buses.forEach(function(bus) {

        bus.stops.forEach(function(stop) {

            const marker = L.marker(
                [stop.latitude, stop.longitude],
                {
                    icon: stopIcon
                }
            ).addTo(map);

            const popupContent =
                "<b>Bus " + escapeHTML(bus.busNumber) + "</b><br>" +
                escapeHTML(stop.name);

            marker.bindPopup(popupContent);

            const markerKey =
                String(bus.busNumber) + "-" + String(stop.order);

            stopMarkers.set(markerKey, marker);

            allCoordinates.push([
                stop.latitude,
                stop.longitude
            ]);

        });

    });

    if (allCoordinates.length > 0) {

        map.fitBounds(allCoordinates, {
            padding: [40, 40],
            maxZoom: 12
        });

    }

}


/* ==========================================
   7. DISTANCE CALCULATION

   Haversine formula.
   Distance is measured in a straight line.
========================================== */

function calculateDistance(lat1, lng1, lat2, lng2) {

    const earthRadius = 6371;

    const toRadians = function(degrees) {
        return degrees * Math.PI / 180;
    };

    const differenceLat = toRadians(lat2 - lat1);
    const differenceLng = toRadians(lng2 - lng1);

    const a =
        Math.sin(differenceLat / 2) ** 2 +
        Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(differenceLng / 2) ** 2;

    const c =
        2 * Math.atan2(
            Math.sqrt(a),
            Math.sqrt(1 - a)
        );

    return earthRadius * c;

}


/* ==========================================
   8. FORMAT DISTANCE
========================================== */

function formatDistance(distance) {

    if (distance < 1) {
        return Math.round(distance * 1000) + " metres";
    }

    return distance.toFixed(2) + " km";

}


/* ==========================================
   9. SELECT STUDENT LOCATION
========================================== */

function selectLocation(latitude, longitude, description) {

    selectedLocation = {
        latitude: latitude,
        longitude: longitude
    };

    // Remove previous home marker.

    if (homeMarker) {
        map.removeLayer(homeMarker);
    }

    // Add marker for the student's location.

    homeMarker = L.marker(
        [latitude, longitude],
        {
            icon: homeIcon
        }
    ).addTo(map);

    homeMarker.bindPopup("Your selected location").openPopup();

    map.setView(
        [latitude, longitude],
        14
    );

    selectedLocationText.textContent =
        description + " | " +
        latitude.toFixed(6) + ", " +
        longitude.toFixed(6);

    // Calculate nearest bus routes.

    findNearestRoutes();

}


/* ==========================================
   10. FIND FOUR NEAREST BUS ROUTES

   Finds the nearest stop for each bus,
   then sorts the buses by distance.
========================================== */

function findNearestRoutes() {

    if (!selectedLocation) {
        return;
    }

    resultsContainer.replaceChildren();

    const nearbyRoutes = [];

    buses.forEach(function(bus) {

        if (bus.stops.length === 0) {
            return;
        }

        let nearestStop = null;
        let shortestDistance = Infinity;

        bus.stops.forEach(function(stop) {

            const distance = calculateDistance(

                selectedLocation.latitude,
                selectedLocation.longitude,

                stop.latitude,
                stop.longitude

            );

            if (distance < shortestDistance) {

                shortestDistance = distance;
                nearestStop = stop;

            }

        });

        if (nearestStop) {

            nearbyRoutes.push({

                busNumber: bus.busNumber,

                routeName:
                    bus.routeName || "Bus " + bus.busNumber + " Route",

                nearestStop: nearestStop,

                distance: shortestDistance,

                stops: bus.stops

            });

        }

    });

    // Sort buses from nearest to farthest.

    nearbyRoutes.sort(function(a, b) {
        return a.distance - b.distance;
    });

    // Show up to four nearest bus routes.

    const nearestFour = nearbyRoutes.slice(0, 4);

    if (nearestFour.length === 0) {

        showStatus(
            "No valid bus routes are available.",
            "error"
        );

        return;

    }

    showStatus(
        "Found " + nearestFour.length +
        " available bus route(s). Each bus is ranked by its nearest pickup stop.",
        "success"
    );

    nearestFour.forEach(function(route, index) {

        displayRouteCard(route, index);

    });

}


/* ==========================================
   11. DISPLAY BUS ROUTE CARDS
========================================== */

function displayRouteCard(route, index) {

    const card = document.createElement("article");
    card.className = "result-card";

    // Top section.

    const top = document.createElement("div");
    top.className = "result-top";

    const busBadge = document.createElement("span");
    busBadge.className = "bus-badge";
    busBadge.textContent = "🚌 Bus " + route.busNumber;

    const rankBadge = document.createElement("span");
    rankBadge.className = "rank-badge";
    rankBadge.textContent = "Nearest Route #" + (index + 1);

    top.appendChild(busBadge);
    top.appendChild(rankBadge);

    // Route title.

    const heading = document.createElement("h3");
    heading.textContent = route.routeName;

    // Nearest pickup stop.

    const pickup = document.createElement("p");
    pickup.textContent =
        "Nearest pickup: " + route.nearestStop.name;

    // Distance.

    const distance = document.createElement("p");
    distance.className = "distance-value";
    distance.textContent = formatDistance(route.distance);

    // Coordinates.

    const coordinates = document.createElement("p");
    coordinates.className = "coordinate-text";

    coordinates.textContent =
        "Pickup coordinates: " +
        route.nearestStop.latitude + ", " +
        route.nearestStop.longitude;

    // Stop count.

    const stopCount = document.createElement("p");
    stopCount.className = "coordinate-text";
    stopCount.textContent =
        "Stops in this bus route: " + route.stops.length;

    // Action buttons.

    const actions = document.createElement("div");
    actions.className = "result-actions";

    const mapButton = document.createElement("button");
    mapButton.className = "map-button";
    mapButton.textContent = "📍 Show Stops on Map";

    mapButton.addEventListener("click", function() {

        showRouteOnMap(route);

    });

    const directionsButton = document.createElement("a");
    directionsButton.className = "directions-button";
    directionsButton.textContent = "🗺️ Get Directions";

    const directionsURL =
        "https://www.google.com/maps/dir/?api=1" +
        "&origin=" +
        selectedLocation.latitude + "," +
        selectedLocation.longitude +
        "&destination=" +
        route.nearestStop.latitude + "," +
        route.nearestStop.longitude +
        "&travelmode=walking";

    directionsButton.href = directionsURL;
    directionsButton.target = "_blank";
    directionsButton.rel = "noopener noreferrer";

    actions.appendChild(mapButton);
    actions.appendChild(directionsButton);

    // Add everything to the card.

    card.appendChild(top);
    card.appendChild(heading);
    card.appendChild(pickup);
    card.appendChild(distance);
    card.appendChild(coordinates);
    card.appendChild(stopCount);
    card.appendChild(actions);

    resultsContainer.appendChild(card);

}


/* ==========================================
   12. DISPLAY SELECTED BUS STOPS ON MAP

   The connecting line follows the supplied
   stop order. It is not a road-following path.
========================================== */

function showRouteOnMap(route) {

    // Remove previously drawn lines.

    routeLines.forEach(function(line) {

        map.removeLayer(line);

    });

    routeLines = [];

    // Arrange stops by their supplied order.

    const orderedStops = route.stops
        .slice()
        .sort(function(a, b) {
            return a.order - b.order;
        });

    const coordinates = orderedStops.map(function(stop) {

        return [
            stop.latitude,
            stop.longitude
        ];

    });

    if (coordinates.length > 1) {

        const routeLine = L.polyline(
            coordinates,
            {
                color: "#168653",
                weight: 5,
                opacity: 0.8
            }
        ).addTo(map);

        routeLines.push(routeLine);

        map.fitBounds(
            routeLine.getBounds(),
            {
                padding: [40, 40]
            }
        );

    }

    else if (coordinates.length === 1) {

        map.setView(coordinates[0], 15);

    }

    // Open the nearest pickup stop.

    const nearest = route.nearestStop;

    const markerKey =
        String(route.busNumber) + "-" + String(nearest.order);

    const marker = stopMarkers.get(markerKey);

    if (marker) {
        marker.openPopup();
    }

    showStatus(
        "Showing Bus " + route.busNumber +
        " stops in their supplied order. The line is not an actual road route.",
        "success"
    );

    document.getElementById("map-section")
        .scrollIntoView({
            behavior: "smooth"
        });

}


/* ==========================================
   13. READ COORDINATES DIRECTLY

   Students can enter:
   17.3850, 78.4867
========================================== */

function readCoordinates(query) {

    const match = query.match(
        /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/
    );

    if (!match) {
        return null;
    }

    const latitude = Number(match[1]);
    const longitude = Number(match[2]);

    if (
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
    ) {
        return null;
    }

    return {
        latitude: latitude,
        longitude: longitude
    };

}


/* ==========================================
   14. SEARCH ADDRESS

   Uses free OpenStreetMap Nominatim.
========================================== */

async function searchLocation() {

    const address = locationInput.value.trim();

    if (!address) {

        showStatus(
            "Please enter your address or landmark.",
            "error"
        );

        locationInput.focus();
        return;

    }

    searchBtn.disabled = true;
    searchBtn.textContent = "Searching...";

    try {

        // First check for manually entered coordinates.

        const coordinates = readCoordinates(address);

        if (coordinates) {

            selectLocation(
                coordinates.latitude,
                coordinates.longitude,
                "Entered Coordinates"
            );

            document.getElementById("routes")
                .scrollIntoView({
                    behavior: "smooth"
                });

            return;

        }

        // Respect the public search service's
        // one-request-per-second usage guideline.

        const waitTime = Math.max(
            0,
            1100 - (Date.now() - lastSearchTime)
        );

        if (waitTime > 0) {

            showStatus("Please wait while we prepare your search.");

            await new Promise(function(resolve) {
                setTimeout(resolve, waitTime);
            });

        }

        lastSearchTime = Date.now();

        showStatus("Finding your location...");

        const url = new URL(
            "https://nominatim.openstreetmap.org/search"
        );

        url.searchParams.set("format", "jsonv2");

        url.searchParams.set(
            "q",
            address + ", Hyderabad, Telangana, India"
        );

        url.searchParams.set("limit", "1");
        url.searchParams.set("countrycodes", "in");

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error("Location search service is unavailable.");
        }

        const results = await response.json();

        if (!results || results.length === 0) {

            showStatus(
                "Location not found. Try another address or select a location on the map.",
                "error"
            );

            return;

        }

        const latitude = Number(results[0].lat);
        const longitude = Number(results[0].lon);

        if (
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude)
        ) {
            throw new Error("Invalid location coordinates.");
        }

        const locationName =
            results[0].display_name || address;

        const shortName = locationName
            .split(",")
            .slice(0, 4)
            .join(",");

        selectLocation(
            latitude,
            longitude,
            shortName
        );

        document.getElementById("routes")
            .scrollIntoView({
                behavior: "smooth"
            });

    }

    catch (error) {

        console.error(error);

        showStatus(
            "Search failed. Check your internet connection or select your location directly on the map.",
            "error"
        );

    }

    finally {

        searchBtn.disabled = false;
        searchBtn.textContent = "Search Buses";

    }

}


/* ==========================================
   15. SEARCH BUTTON AND ENTER KEY
========================================== */

searchBtn.addEventListener(
    "click",
    searchLocation
);

locationInput.addEventListener(
    "keydown",
    function(event) {

        if (event.key === "Enter") {
            searchLocation();
        }

    }
);


/* ==========================================
   16. SELECT LOCATION DIRECTLY ON MAP
========================================== */

map.on("click", function(event) {

    const latitude = event.latlng.lat;
    const longitude = event.latlng.lng;

    locationInput.value =
        latitude.toFixed(6) + ", " +
        longitude.toFixed(6);

    selectLocation(
        latitude,
        longitude,
        "Location selected on map"
    );

    document.getElementById("routes")
        .scrollIntoView({
            behavior: "smooth"
        });

});


/* ==========================================
   17. SAFE HTML TEXT
========================================== */

function escapeHTML(value) {

    return String(value).replace(
        /[&<>"']/g,

        function(character) {

            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            }[character];

        }

    );

}


/* ==========================================
   18. START WEBSITE
========================================== */

loadBusData();

console.log("GCET Bus Finder is starting...");
