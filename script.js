
/* ==========================================
   GCET BUSCONNECT
   BUS 07 + BUS 29
   SMART ADDRESS SEARCH
   PLUS CODE SUPPORT
   NEAREST BUS ROUTE FINDER
========================================== */


/* ==========================================
   1. INITIALIZE THE MAP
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


// Load OpenStreetMap.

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

let lastNominatimRequest = 0;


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
   5. SAFE HTML TEXT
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
   6. LOAD BUS DATABASE

   Loads Bus 07 and Bus 29 from bus-data.json.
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


        // Validate all bus stops.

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
   7. DISPLAY ALL BUS STOPS ON MAP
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
   8. DISTANCE CALCULATION

   Haversine formula.
   Returns straight-line distance in kilometres.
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
   9. FORMAT DISTANCE
========================================== */

function formatDistance(distance) {

    if (distance < 1) {

        return Math.round(distance * 1000) + " metres";

    }

    return distance.toFixed(2) + " km";

}


/* ==========================================
   10. SELECT STUDENT LOCATION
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


    // Remove old student marker.

    if (homeMarker) {

        map.removeLayer(homeMarker);

    }


    // Add new student marker.

    homeMarker = L.marker(

        [latitude, longitude],

        {
            icon: homeIcon
        }

    ).addTo(map);


    homeMarker.bindPopup(

        "<b>Your selected location</b>"

    ).openPopup();


    // Move map towards selected location.

    map.setView(

        [latitude, longitude],

        14

    );


    // Display selected coordinates.

    selectedLocationText.textContent =

        description +
        " | " +
        latitude.toFixed(6) +
        ", " +
        longitude.toFixed(6);


    // Find nearest buses.

    findNearestRoutes();

}


/* ==========================================
   11. FIND NEAREST BUS ROUTES

   Finds the nearest stop for every bus.
   Sorts all buses by their nearest-stop distance.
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


    // Sort routes from nearest to farthest.

    nearbyRoutes.sort(function(a, b) {

        return a.distance - b.distance;

    });


    // Display up to four nearest buses.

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
   12. DISPLAY BUS ROUTE CARDS
========================================== */

function displayRouteCard(route, index) {

    const card = document.createElement("article");

    card.className = "result-card";


    // Bus information.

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


    // Route name.

    const heading = document.createElement("h3");

    heading.textContent = route.routeName;


    // Pickup point.

    const pickup = document.createElement("p");

    pickup.textContent =

        "Nearest pickup: " + route.nearestStop.name;


    // Distance.

    const distance = document.createElement("p");

    distance.className = "distance-value";

    distance.textContent =

        formatDistance(route.distance);


    // Coordinates.

    const coordinates = document.createElement("p");

    coordinates.className = "coordinate-text";

    coordinates.textContent =

        "Pickup coordinates: " +

        route.nearestStop.latitude +
        ", " +

        route.nearestStop.longitude;


    // Total stops.

    const stopCount = document.createElement("p");

    stopCount.className = "coordinate-text";

    stopCount.textContent =

        "Stops in this route: " +
        route.stops.length;


    // Buttons.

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


    // Build card.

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
   13. DISPLAY BUS ROUTE ON MAP

   The connecting line follows the supplied
   stop order. It does not follow actual roads.
========================================== */

function showRouteOnMap(route) {

    // Remove previous route lines.

    routeLines.forEach(function(line) {

        map.removeLayer(line);

    });

    routeLines = [];


    // Sort stops in their supplied order.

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


    // Open nearest pickup marker.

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
   14. READ DIRECT COORDINATES

   Example:
   17.5066691, 78.4933597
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
   15. PHOTON ADDRESS SEARCH

   Returns latitude and longitude.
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
   16. NOMINATIM FALLBACK SEARCH

   Public Nominatim is used only as a fallback.
   Keep at least one second between requests.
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
   17. NORMALIZE PHOTON RESULT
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


    // Photon order:
    // [longitude, latitude]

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
   18. NORMALIZE NOMINATIM RESULT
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
   19. SEARCH A NORMAL ADDRESS

   Try Photon first.
   Then try Nominatim if Photon fails.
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


    // First try Photon.

    for (const query of queries) {

        const results = await searchPhoton(query);


        if (results.length > 0) {

            const location = photonResultToLocation(results[0]);


            if (location) {

                return location;

            }

        }

    }


    // If Photon fails, try Nominatim.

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
   20. FIND LOCALITY FOR SHORT PLUS CODE

   Example:
   8HPV+8V9 Hayathnagar Hyderabad

   The nearby locality helps recover the
   full Plus Code.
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


    // Try the complete locality.

    addCandidate(cleanLocality);


    // Try broader locality names first.

    parts.slice().reverse().forEach(function(part) {

        addCandidate(part);


        // Remove possible incomplete Khalsa suffix.

        addCandidate(

            part.replace(/\b(?:khalsa|kha)\b/i, "").trim()

        );

    });


    // Hyderabad-specific locality fallback.

    if (/hayathnagar/i.test(cleanLocality)) {

        addCandidate("Hayathnagar");

    }


    if (/hyderabad|telangana/i.test(cleanLocality)) {

        addCandidate("Hyderabad");

    }


    // Search using Photon.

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


    // Try Nominatim if Photon cannot find the locality.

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


    // Final fallback:
    // Only use Hyderabad centre when the input
    // clearly identifies the Hyderabad region.

    if (/hyderabad|telangana|hayathnagar/i.test(cleanLocality)) {

        console.warn(

            "Using approximate Hyderabad reference for short Plus Code."

        );


        return {

            latitude: HYDERABAD_REFERENCE.latitude,

            longitude: HYDERABAD_REFERENCE.longitude,

            name: "Approximate Hyderabad reference"

        };

    }


    return null;

}


/* ==========================================
   21. EXTRACT PLUS CODE FROM SEARCH TEXT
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
   22. CONVERT PLUS CODE TO COORDINATES

   Full Plus Code:
   Decode directly.

   Short Plus Code:
   Find its locality, recover the full code,
   then decode it.
========================================== */

async function convertPlusCode(code, completeAddress) {

    if (typeof OpenLocationCode === "undefined") {

        throw new Error(

            "Plus Code library did not load. Check your internet connection."

        );

    }


    let fullCode = code;


    const separatorPosition = code.indexOf("+");


    // Check whether the code is a full code.

    const isFullCode = separatorPosition === 8;


    if (!isFullCode) {

        // Remove the short code to obtain locality.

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


        // Recover the complete code.

        fullCode = OpenLocationCode.recoverNearest(

            code,

            reference.latitude,

            reference.longitude

        );

    }


    // Decode the full code.

    const area = OpenLocationCode.decode(fullCode);


    return {

        latitude: area.latitudeCenter,

        longitude: area.longitudeCenter,

        name: "Plus Code " + code,

        fullCode: fullCode

    };

}


/* ==========================================
   23. MAIN SEARCH FUNCTION

   Supports:
   - Full residential addresses
   - Google Plus Codes
   - Direct coordinates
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


        // STEP 1: Check direct coordinates.

        const directCoordinates = readCoordinates(address);


        if (directCoordinates) {

            selectLocation(

                directCoordinates.latitude,

                directCoordinates.longitude,

                "Entered Coordinates"

            );

        }


        else {

            // STEP 2: Check Plus Code.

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

                // STEP 3: Search normal address.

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


        // Scroll to nearby bus routes.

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
   24. SEARCH BUTTON AND ENTER KEY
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
   25. SELECT LOCATION DIRECTLY ON MAP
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
   26. START WEBSITE
========================================== */

loadBusData();


console.log("GCET BusConnect loaded successfully.");
