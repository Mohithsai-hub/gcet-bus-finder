
/* ==========================================
   GCET BUSCONNECT
   BUS 07 + BUS 29
   SMART ADDRESS SEARCH
   PLUS CODE SUPPORT
   NEAREST BUS ROUTE FINDER
   LIVE BUS TRACKING WITH SUPABASE
   ACTIVE TRIP VERIFICATION
========================================== */


/* ==========================================
   1. SUPABASE CONFIGURATION
========================================== */

const SUPABASE_URL =
    "https://yzvbthwdwjfcaspcqfqj.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
    "sb_publishable__sNxnuQN1cOwufQDkg3CpQ_9zA9H2Dz";

const LIVE_BUS_ID =
    "911a0627-086c-41fc-920c-c4f7f091acb2";

const LIVE_BUS_NUMBER = "07";

const LIVE_UPDATE_INTERVAL = 5000;


if (!window.supabase) {
    throw new Error(
        "Supabase library not loaded. Check index.html."
    );
}


const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);


/* ==========================================
   2. INITIALIZE THE MAP
========================================== */

const HYDERABAD_REFERENCE = {
    latitude: 17.3850,
    longitude: 78.4867
};

const map = L.map("map").setView(
    [
        HYDERABAD_REFERENCE.latitude,
        HYDERABAD_REFERENCE.longitude
    ],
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
   3. WEBSITE VARIABLES
========================================== */

let buses = [];

let selectedLocation = null;

let homeMarker = null;

let routeLines = [];

let lastNominatimRequest = 0;


// Live tracking variables.

let liveBusMarker = null;

let liveTrackingInterval = null;

let liveTrackingRequestInProgress = false;


// Store all bus stop markers.

const stopMarkers = new Map();


// HTML elements.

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
   4. MAP MARKER DESIGNS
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


// Live Bus 07 icon.

const liveBusIcon = L.divIcon({

    className: "",

    html: `
        <div style="
            display:flex;
            flex-direction:column;
            align-items:center;
            justify-content:center;
            width:64px;
            height:64px;
            filter:drop-shadow(0 2px 4px rgba(0,0,0,0.4));
        ">
            <div style="
                background:#173B70;
                color:white;
                border:2px solid white;
                border-radius:10px;
                padding:5px 9px;
                font-size:13px;
                font-weight:bold;
                white-space:nowrap;
            ">
                🚌 BUS 07
            </div>

            <div style="
                width:0;
                height:0;
                border-left:8px solid transparent;
                border-right:8px solid transparent;
                border-top:10px solid #173B70;
            "></div>
        </div>
    `,

    iconSize: [64, 64],

    iconAnchor: [32, 42]

});


/* ==========================================
   5. LIVE TRACKING STATUS DISPLAY
========================================== */

const liveBusStatus = document.createElement("div");

liveBusStatus.id = "liveBusStatus";

liveBusStatus.style.cssText = `
    margin:15px 0;
    padding:14px 18px;
    border-radius:10px;
    background:#eef4ff;
    color:#173B70;
    font-weight:600;
    font-size:14px;
    line-height:1.7;
`;

liveBusStatus.innerHTML =
    "🔄 Connecting to live Bus 07 tracking...";


const mapElement = document.getElementById("map");

mapElement.parentNode.insertBefore(
    liveBusStatus,
    mapElement
);


function updateLiveBusStatus(message, type = "info") {

    liveBusStatus.textContent = message;

    if (type === "success") {

        liveBusStatus.style.background = "#e8f7ed";

        liveBusStatus.style.color = "#166534";

    }

    else if (type === "error") {

        liveBusStatus.style.background = "#feecec";

        liveBusStatus.style.color = "#991b1b";

    }

    else {

        liveBusStatus.style.background = "#eef4ff";

        liveBusStatus.style.color = "#173B70";

    }

}


/* ==========================================
   6. STATUS MESSAGE
========================================== */

function showStatus(message, type = "") {

    statusMessage.textContent = message;

    statusMessage.className = "status-message";

    if (type) {

        statusMessage.classList.add(type);

    }

}


/* ==========================================
   7. SAFE HTML TEXT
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
   8. LOAD BUS DATABASE
========================================== */

async function loadBusData() {

    showStatus("Loading available bus routes...");

    try {

        const response = await fetch("bus-data.json");

        if (!response.ok) {

            throw new Error("Unable to load bus-data.json.");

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

            throw new Error("No valid bus routes found.");

        }


        displayAllBusStops();


        showStatus(

            buses.length +
            " bus routes loaded successfully.",

            "success"

        );


        console.log("Bus database:", buses);

    }

    catch (error) {

        console.error(error);

        showStatus(

            "Unable to load bus data. Check bus-data.json and use Live Server.",

            "error"

        );

    }

}


/* ==========================================
   9. DISPLAY ALL BUS STOPS ON MAP
========================================== */

function displayAllBusStops() {

    const allCoordinates = [];


    buses.forEach(function(bus) {

        bus.stops.forEach(function(stop) {

            const marker = L.marker(

                [
                    stop.latitude,
                    stop.longitude
                ],

                {
                    icon: stopIcon
                }

            ).addTo(map);


            marker.bindPopup(

                "<b>Bus " +
                escapeHTML(bus.busNumber) +
                "</b><br>" +

                escapeHTML(stop.name)

            );


            const markerKey =

                String(bus.busNumber) +
                "-" +
                String(stop.order);


            stopMarkers.set(markerKey, marker);


            allCoordinates.push([

                stop.latitude,
                stop.longitude

            ]);

        });

    });


    if (allCoordinates.length > 0) {

        map.fitBounds(

            allCoordinates,

            {
                padding: [40, 40],
                maxZoom: 12
            }

        );

    }

}


/* ==========================================
   10. DISTANCE CALCULATION
========================================== */

function calculateDistance(

    lat1,
    lng1,
    lat2,
    lng2

) {

    const earthRadius = 6371;

    const toRadians = function(degrees) {

        return degrees * Math.PI / 180;

    };


    const differenceLat =
        toRadians(lat2 - lat1);

    const differenceLng =
        toRadians(lng2 - lng1);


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
   11. FORMAT DISTANCE
========================================== */

function formatDistance(distance) {

    if (distance < 1) {

        return Math.round(distance * 1000) + " metres";

    }

    return distance.toFixed(2) + " km";

}


/* ==========================================
   12. SELECT STUDENT LOCATION
========================================== */

function selectLocation(

    latitude,
    longitude,
    description

) {

    selectedLocation = {

        latitude: latitude,

        longitude: longitude

    };


    if (homeMarker) {

        map.removeLayer(homeMarker);

    }


    homeMarker = L.marker(

        [latitude, longitude],

        {
            icon: homeIcon
        }

    ).addTo(map);


    homeMarker.bindPopup(

        "<b>Your selected location</b>"

    ).openPopup();


    map.setView(

        [latitude, longitude],

        14

    );


    selectedLocationText.textContent =

        description +
        " | " +
        latitude.toFixed(6) +
        ", " +
        longitude.toFixed(6);


    findNearestRoutes();

}


/* ==========================================
   13. FIND NEAREST BUS ROUTES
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

                    bus.routeName ||
                    "Bus " + bus.busNumber + " Route",

                nearestStop: nearestStop,

                distance: shortestDistance,

                stops: bus.stops

            });

        }

    });


    nearbyRoutes.sort(function(a, b) {

        return a.distance - b.distance;

    });


    const nearestFour = nearbyRoutes.slice(0, 4);


    if (nearestFour.length === 0) {

        showStatus(

            "No bus routes with valid coordinates are available.",

            "error"

        );

        return;

    }


    showStatus(

        "Found " +
        nearestFour.length +
        " nearby bus route(s).",

        "success"

    );


    nearestFour.forEach(function(route, index) {

        displayRouteCard(route, index);

    });

}


/* ==========================================
   14. DISPLAY BUS ROUTE CARDS
========================================== */

function displayRouteCard(route, index) {

    const card = document.createElement("article");

    card.className = "result-card";


    const top = document.createElement("div");

    top.className = "result-top";


    const busBadge = document.createElement("span");

    busBadge.className = "bus-badge";

    busBadge.textContent =

        "🚌 Bus " + route.busNumber;


    const rankBadge = document.createElement("span");

    rankBadge.className = "rank-badge";

    rankBadge.textContent =

        "Nearest Route #" + (index + 1);


    top.appendChild(busBadge);

    top.appendChild(rankBadge);


    const heading = document.createElement("h3");

    heading.textContent = route.routeName;


    const pickup = document.createElement("p");

    pickup.textContent =

        "Nearest pickup: " + route.nearestStop.name;


    const distance = document.createElement("p");

    distance.className = "distance-value";

    distance.textContent =

        formatDistance(route.distance);


    const coordinates = document.createElement("p");

    coordinates.className = "coordinate-text";

    coordinates.textContent =

        "Pickup coordinates: " +

        route.nearestStop.latitude +
        ", " +

        route.nearestStop.longitude;


    const stopCount = document.createElement("p");

    stopCount.className = "coordinate-text";

    stopCount.textContent =

        "Stops in this route: " +
        route.stops.length;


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

        selectedLocation.latitude +
        "," +
        selectedLocation.longitude +

        "&destination=" +

        route.nearestStop.latitude +
        "," +
        route.nearestStop.longitude +

        "&travelmode=walking";


    directionsButton.href = directionsURL;

    directionsButton.target = "_blank";

    directionsButton.rel = "noopener noreferrer";


    actions.appendChild(mapButton);

    actions.appendChild(directionsButton);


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
   15. DISPLAY BUS ROUTE ON MAP
========================================== */

function showRouteOnMap(route) {

    routeLines.forEach(function(line) {

        map.removeLayer(line);

    });

    routeLines = [];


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


    const nearest = route.nearestStop;

    const markerKey =

        String(route.busNumber) +
        "-" +
        String(nearest.order);


    const marker = stopMarkers.get(markerKey);

    if (marker) {

        marker.openPopup();

    }


    showStatus(

        "Showing Bus " +
        route.busNumber +
        ". The connecting line is not an actual road route.",

        "success"

    );


    document.getElementById("map-section")

        .scrollIntoView({

            behavior: "smooth"

        });

}


/* ==========================================
   16. READ DIRECT COORDINATES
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
   17. PHOTON ADDRESS SEARCH
========================================== */

async function searchPhoton(query) {

    try {

        const url = new URL(

            "https://photon.komoot.io/api/"

        );


        url.searchParams.set("q", query);

        url.searchParams.set("limit", "5");

        url.searchParams.set("lat", "17.3850");

        url.searchParams.set("lon", "78.4867");

        url.searchParams.set("zoom", "10");

        url.searchParams.set("lang", "en");


        const response = await fetch(url);


        if (!response.ok) {

            throw new Error("Photon search unavailable.");

        }


        const data = await response.json();


        return Array.isArray(data.features)

            ? data.features

            : [];

    }

    catch (error) {

        console.warn("Photon search:", error);

        return [];

    }

}


/* ==========================================
   18. NOMINATIM FALLBACK SEARCH
========================================== */

async function searchNominatim(query) {

    try {

        const elapsed =

            Date.now() - lastNominatimRequest;


        const waitTime = Math.max(

            0,

            1100 - elapsed

        );


        if (waitTime > 0) {

            await new Promise(function(resolve) {

                setTimeout(resolve, waitTime);

            });

        }


        lastNominatimRequest = Date.now();


        const url = new URL(

            "https://nominatim.openstreetmap.org/search"

        );


        url.searchParams.set("format", "jsonv2");

        url.searchParams.set("q", query);

        url.searchParams.set("limit", "5");

        url.searchParams.set("countrycodes", "in");


        const response = await fetch(url, {

            headers: {

                "Accept": "application/json"

            }

        });


        if (!response.ok) {

            throw new Error("Nominatim search unavailable.");

        }


        return await response.json();

    }

    catch (error) {

        console.warn("Nominatim search:", error);

        return [];

    }

}


/* ==========================================
   19. NORMALIZE PHOTON RESULT
========================================== */

function photonResultToLocation(feature) {

    if (

        !feature ||
        !feature.geometry ||
        !Array.isArray(feature.geometry.coordinates)

    ) {

        return null;

    }


    const coordinates = feature.geometry.coordinates;


    const longitude = Number(coordinates[0]);

    const latitude = Number(coordinates[1]);


    if (

        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)

    ) {

        return null;

    }


    const properties = feature.properties || {};


    const name = [

        properties.name,

        properties.street,

        properties.suburb,

        properties.city,

        properties.state

    ].filter(Boolean);


    return {

        latitude: latitude,

        longitude: longitude,

        name: [...new Set(name)].join(", ")

    };

}


/* ==========================================
   20. NORMALIZE NOMINATIM RESULT
========================================== */

function nominatimResultToLocation(place) {

    if (!place) {

        return null;

    }


    const latitude = Number(place.lat);

    const longitude = Number(place.lon);


    if (

        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)

    ) {

        return null;

    }


    return {

        latitude: latitude,

        longitude: longitude,

        name: place.display_name || "Found Address"

    };

}


/* ==========================================
   21. SEARCH A NORMAL ADDRESS
========================================== */

async function geocodeAddress(address) {

    const cleanedAddress = address

        .replace(/_/g, " ")

        .replace(/\s+/g, " ")

        .trim();


    const queries = [cleanedAddress];


    if (!/hyderabad/i.test(cleanedAddress)) {

        queries.push(

            cleanedAddress +
            ", Hyderabad, Telangana, India"

        );

    }


    for (const query of queries) {

        const results = await searchPhoton(query);


        if (results.length > 0) {

            const location = photonResultToLocation(results[0]);


            if (location) {

                return location;

            }

        }

    }


    showStatus(

        "Trying another address search service..."

    );


    for (const query of queries) {

        const results = await searchNominatim(query);


        if (results.length > 0) {

            const location =

                nominatimResultToLocation(results[0]);


            if (location) {

                return location;

            }

        }

    }


    return null;

}


/* ==========================================
   22. FIND LOCALITY FOR SHORT PLUS CODE
========================================== */

async function findReferenceLocation(locality) {

    let cleanLocality = locality

        .replace(/_/g, " ")

        .replace(/\s+/g, " ")

        .trim();


    if (!cleanLocality) {

        return null;

    }


    const parts = cleanLocality

        .split(",")

        .map(function(part) {

            return part.trim();

        })

        .filter(Boolean);


    const candidates = [];


    function addCandidate(value) {

        const cleaned = value.trim();


        if (

            cleaned &&
            !candidates.some(function(item) {

                return item.toLowerCase() ===
                    cleaned.toLowerCase();

            })

        ) {

            candidates.push(cleaned);

        }

    }


    addCandidate(cleanLocality);


    parts.slice().reverse().forEach(function(part) {

        addCandidate(part);


        addCandidate(

            part.replace(/\b(?:khalsa|kha)\b/i, "").trim()

        );

    });


    if (/hayathnagar/i.test(cleanLocality)) {

        addCandidate("Hayathnagar");

    }


    if (/hyderabad|telangana/i.test(cleanLocality)) {

        addCandidate("Hyderabad");

    }


    for (const candidate of candidates) {

        const query =

            candidate +
            ", Hyderabad, Telangana, India";


        const results = await searchPhoton(query);


        if (results.length > 0) {

            const location =

                photonResultToLocation(results[0]);


            if (location) {

                return location;

            }

        }

    }


    for (const candidate of candidates) {

        const query =

            candidate +
            ", Hyderabad, Telangana, India";


        const results = await searchNominatim(query);


        if (results.length > 0) {

            const location =

                nominatimResultToLocation(results[0]);


            if (location) {

                return location;

            }

        }

    }


    if (/hyderabad|telangana|hayathnagar/i.test(cleanLocality)) {

        return {

            latitude: HYDERABAD_REFERENCE.latitude,

            longitude: HYDERABAD_REFERENCE.longitude,

            name: "Approximate Hyderabad reference"

        };

    }


    return null;

}


/* ==========================================
   23. EXTRACT PLUS CODE FROM SEARCH TEXT
========================================== */

function extractPlusCode(text) {

    const pattern =

        /\b[23456789CFGHJMPQRVWX]{2,8}\s*\+\s*[23456789CFGHJMPQRVWX]{2,7}\b/i;


    const match = text.match(pattern);


    if (!match) {

        return null;

    }


    return match[0]

        .replace(/\s/g, "")

        .toUpperCase();

}


/* ==========================================
   24. CONVERT PLUS CODE TO COORDINATES
========================================== */

async function convertPlusCode(code, completeAddress) {

    if (typeof OpenLocationCode === "undefined") {

        throw new Error(

            "Plus Code library did not load. Check your internet connection."

        );

    }


    let fullCode = code;


    const separatorPosition = code.indexOf("+");


    const isFullCode = separatorPosition === 8;


    if (!isFullCode) {

        const locality = completeAddress

            .replace(new RegExp(

                code.replace("+", "\\+"),

                "i"

            ), "")

            .replace(/_/g, " ")

            .replace(/\s+/g, " ")

            .replace(/^[,\s]+|[,\s]+$/g, "");


        if (!locality) {

            throw new Error(

                "Please add a nearby locality to your short Plus Code."

            );

        }


        showStatus(

            "Finding the nearby area to recover your Plus Code..."

        );


        const reference =

            await findReferenceLocation(locality);


        if (!reference) {

            throw new Error(

                "Could not identify the locality. Add a nearby area or city name."

            );

        }


        fullCode = OpenLocationCode.recoverNearest(

            code,

            reference.latitude,

            reference.longitude

        );

    }


    const area = OpenLocationCode.decode(fullCode);


    return {

        latitude: area.latitudeCenter,

        longitude: area.longitudeCenter,

        name: "Plus Code " + code,

        fullCode: fullCode

    };

}


/* ==========================================
   25. MAIN SEARCH FUNCTION
========================================== */

async function searchLocation() {

    const address = locationInput.value.trim();


    if (!address) {

        showStatus(

            "Please enter an address, Plus Code or coordinates.",

            "error"

        );

        locationInput.focus();

        return;

    }


    searchBtn.disabled = true;

    searchBtn.textContent = "Searching...";


    try {

        showStatus("Checking your location...");


        const directCoordinates = readCoordinates(address);


        if (directCoordinates) {

            selectLocation(

                directCoordinates.latitude,

                directCoordinates.longitude,

                "Entered Coordinates"

            );

        }


        else {

            const plusCode = extractPlusCode(address);


            if (plusCode) {

                showStatus(

                    "Google Plus Code detected. Finding its coordinates..."

                );


                const location = await convertPlusCode(

                    plusCode,

                    address

                );


                selectLocation(

                    location.latitude,

                    location.longitude,

                    location.name

                );


                showStatus(

                    "Plus Code converted successfully. Nearby buses found.",

                    "success"

                );

            }


            else {

                showStatus(

                    "Searching for your address..."

                );


                const location = await geocodeAddress(address);


                if (!location) {

                    showStatus(

                        "Address not found. Try adding your area, city and PIN code, or select your location on the map.",

                        "error"

                    );

                    return;

                }


                selectLocation(

                    location.latitude,

                    location.longitude,

                    location.name || address

                );


                showStatus(

                    "Address converted into coordinates successfully.",

                    "success"

                );

            }

        }


        document.getElementById("routes")

            .scrollIntoView({

                behavior: "smooth"

            });

    }


    catch (error) {

        console.error("Location search error:", error);


        showStatus(

            error.message ||

            "Unable to find this location. Please try again or select it directly on the map.",

            "error"

        );

    }


    finally {

        searchBtn.disabled = false;

        searchBtn.textContent = "Search Buses";

    }

}


/* ==========================================
   26. REMOVE LIVE BUS MARKER
========================================== */

function removeLiveBusMarker() {

    if (liveBusMarker) {

        map.removeLayer(liveBusMarker);

        liveBusMarker = null;

        console.log(
            "Bus 07 marker removed: No verified active location."
        );

    }

}


/* ==========================================
   27. LIVE BUS TRACKING
   SECURE ACTIVE TRIP VERIFICATION
========================================== */

async function fetchLiveBusLocation() {

    if (liveTrackingRequestInProgress) {

        return;

    }


    liveTrackingRequestInProgress = true;


    try {

        // Call the secure Supabase database function.
        // It checks active trip status and GPS freshness.

        const { data, error } = await supabaseClient

            .rpc("get_public_active_bus07_location");


        if (error) {

            throw error;

        }


        // No active trip or no recent GPS location.

        if (!data || data.length === 0) {

            removeLiveBusMarker();

            updateLiveBusStatus(

                "🚌 Bus 07 is currently not on an active trip, or its GPS location is not recent.",

                "error"

            );

            return;

        }


        const busData = data[0];


        const latitude = Number(busData.latitude);

        const longitude = Number(busData.longitude);


        if (

            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||

            latitude < -90 ||
            latitude > 90 ||

            longitude < -180 ||
            longitude > 180

        ) {

            throw new Error("Invalid GPS coordinates received.");

        }


        // Display only the verified active trip location.

        updateLiveBusMarker(

            busData,

            latitude,

            longitude

        );

    }

    catch (error) {

        console.error(

            "Live Bus 07 tracking error:",

            error

        );


        // Do not leave an old location displayed as live.

        removeLiveBusMarker();


        updateLiveBusStatus(

            "⚠️ Unable to verify Bus 07's active trip. Please try again later.",

            "error"

        );

    }

    finally {

        liveTrackingRequestInProgress = false;

    }

}


/* ==========================================
   28. CREATE OR MOVE LIVE BUS MARKER
========================================== */

function updateLiveBusMarker(

    data,

    latitude,

    longitude

) {

    const accuracy = Number(data.accuracy);

    const speed = Number(data.speed);

    const heading = Number(data.heading);


    const formattedTime = data.updated_at

        ? new Date(data.updated_at).toLocaleString()

        : "Unavailable";


    const speedKmh = Number.isFinite(speed)

        ? Math.max(0, speed * 3.6).toFixed(1)

        : "Unavailable";


    const accuracyText = Number.isFinite(accuracy)

        ? accuracy.toFixed(1) + " metres"

        : "Unavailable";


    const popupContent = `

        <div style="min-width:190px;line-height:1.7;">

            <h3 style="
                margin:0 0 8px;
                color:#173B70;
            ">
                🚌 Bus ${LIVE_BUS_NUMBER}
            </h3>

            <b>Status:</b> Active trip verified<br>

            <b>Latitude:</b> ${latitude.toFixed(7)}<br>

            <b>Longitude:</b> ${longitude.toFixed(7)}<br>

            <b>Speed:</b> ${speedKmh} km/h<br>

            <b>Accuracy:</b> ${accuracyText}<br>

            <b>Heading:</b> ${
                Number.isFinite(heading)
                    ? heading.toFixed(1) + "°"
                    : "Unavailable"
            }<br>

            <b>Last update:</b> ${escapeHTML(formattedTime)}

        </div>

    `;


    // Create marker if this is the first location.

    if (!liveBusMarker) {

        liveBusMarker = L.marker(

            [latitude, longitude],

            {
                icon: liveBusIcon,

                zIndexOffset: 1000

            }

        ).addTo(map);


        liveBusMarker.bindPopup(popupContent);

    }

    else {

        // Move the existing marker.

        liveBusMarker.setLatLng([latitude, longitude]);

        liveBusMarker.setPopupContent(popupContent);

    }


    updateLiveBusStatus(

        "🟢 Bus 07 is LIVE | Active trip verified | Speed: " +
        speedKmh +
        " km/h | GPS accuracy: " +
        accuracyText +
        " | Last update: " +
        formattedTime,

        "success"

    );


    console.log("Verified live Bus 07 location:", {

        latitude: latitude,

        longitude: longitude,

        speed: speedKmh,

        updated_at: data.updated_at

    });

}


/* ==========================================
   29. START LIVE BUS TRACKING
========================================== */

function startLiveBusTracking() {

    console.log(

        "Starting GCET BusConnect verified live bus tracking..."

    );


    // Get initial location immediately.

    fetchLiveBusLocation();


    // Prevent duplicate polling intervals.

    if (liveTrackingInterval) {

        clearInterval(liveTrackingInterval);

    }


    // Fetch latest verified coordinates every 5 seconds.

    liveTrackingInterval = setInterval(

        fetchLiveBusLocation,

        LIVE_UPDATE_INTERVAL

    );

}


/* ==========================================
   30. SEARCH BUTTON AND ENTER KEY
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
   31. SELECT LOCATION DIRECTLY ON MAP
========================================== */

map.on("click", function(event) {

    const latitude = event.latlng.lat;

    const longitude = event.latlng.lng;


    locationInput.value =

        latitude.toFixed(6) +
        ", " +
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
   32. START WEBSITE
========================================== */

loadBusData();

startLiveBusTracking();


console.log(

    "GCET BusConnect loaded successfully."

);
