
/* =====================================
   GCET BUSCONNECT ADMIN
   DAILY BUS SCHEDULING - PROTOTYPE
===================================== */

// Sample buses for development
const buses = ["06", "07", "08", "09", "29"];

let busOperations = {};
let savedSchedules = JSON.parse(
    localStorage.getItem("gcetSavedSchedules") || "[]"
);

// Initially all sample buses operate
buses.forEach(bus => {
    busOperations[bus] = {
        operating: true,
        replacement: ""
    };
});


// Set today's date
const dateInput = document.getElementById("scheduleDate");

const today = new Date();
const localDate = new Date(
    today.getTime() - today.getTimezoneOffset() * 60000
).toISOString().split("T")[0];

dateInput.value = localDate;


// Load bus list button
document.getElementById("loadBusesBtn").addEventListener("click", () => {
    renderBusList();
});


// Display buses
function renderBusList() {

    const container = document.getElementById("busScheduleList");

    container.innerHTML = `
        <h3>Bus Operating Status</h3>
        <p>Select which buses will operate on the selected date.</p>
    `;

    buses.forEach(bus => {

        const details = busOperations[bus];

        const card = document.createElement("div");

        card.style.cssText = `
            border: 1px solid #d6deea;
            border-radius: 10px;
            padding: 18px;
            margin-top: 12px;
            background: #ffffff;
        `;

        const status = document.createElement("select");

        status.innerHTML = `
            <option value="yes">Operating</option>
            <option value="no">Not Operating</option>
        `;

        status.value = details.operating ? "yes" : "no";

        const replacement = document.createElement("select");

        replacement.innerHTML = `
            <option value="">Select replacement bus</option>
            ${buses
                .filter(otherBus => otherBus !== bus)
                .map(otherBus => `
                    <option value="${otherBus}">Bus ${otherBus}</option>
                `).join("")}
        `;

        replacement.value = details.replacement;

        const replacementArea = document.createElement("div");

        replacementArea.style.cssText = `
            margin-top: 12px;
            display: ${details.operating ? "none" : "block"};
        `;

        replacementArea.innerHTML = `
            <label style="display:block; margin-bottom:8px;">
                Students of Bus ${bus} should board:
            </label>
        `;

        replacementArea.appendChild(replacement);

        status.addEventListener("change", () => {

            details.operating = status.value === "yes";

            if (details.operating) {
                details.replacement = "";
                replacement.value = "";
                replacementArea.style.display = "none";
            } else {
                replacementArea.style.display = "block";
            }

            updateStatistics();
        });

        replacement.addEventListener("change", () => {
            details.replacement = replacement.value;
        });

        const heading = document.createElement("h3");
        heading.textContent = `Bus ${bus}`;

        const statusLabel = document.createElement("label");
        statusLabel.textContent = "Operating status:";
        statusLabel.style.cssText = "display:block; margin:12px 0 8px;";

        status.style.cssText = `
            padding: 10px;
            border: 1px solid #d6deea;
            border-radius: 6px;
            width: 100%;
        `;

        replacement.style.cssText = status.style.cssText;

        card.appendChild(heading);
        card.appendChild(statusLabel);
        card.appendChild(status);
        card.appendChild(replacementArea);

        container.appendChild(card);
    });

    addScheduleButtons();
    updateStatistics();
}


// Add save and preview buttons
function addScheduleButtons() {

    const container = document.getElementById("busScheduleList");

    const actions = document.createElement("div");

    actions.style.cssText = `
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        margin-top: 22px;
    `;

    actions.innerHTML = `
        <button id="saveScheduleBtn">Save as Template</button>
        <button id="previewScheduleBtn">Preview Schedule</button>
    `;

    container.appendChild(actions);

    document.getElementById("saveScheduleBtn")
        .addEventListener("click", saveSchedule);

    document.getElementById("previewScheduleBtn")
        .addEventListener("click", previewSchedule);
}


// Collect current schedule
function getCurrentSchedule() {

    return {
        date: dateInput.value,
        type: document.getElementById("scheduleType").value,
        buses: JSON.parse(JSON.stringify(busOperations))
    };
}


// Save schedule template
function saveSchedule() {

    const name = prompt("Enter a name for this saved schedule:");

    if (!name || !name.trim()) {
        return;
    }

    const schedule = getCurrentSchedule();

    schedule.id = Date.now();
    schedule.name = name.trim();

    savedSchedules.push(schedule);

    localStorage.setItem(
        "gcetSavedSchedules",
        JSON.stringify(savedSchedules)
    );

    renderSavedSchedules();

    alert("Schedule template saved successfully!");
}


// Display saved schedules
function renderSavedSchedules() {

    const container = document.getElementById("savedScheduleList");

    container.innerHTML = "";

    if (savedSchedules.length === 0) {
        container.textContent = "No saved schedules yet.";
        return;
    }

    savedSchedules.forEach(schedule => {

        const card = document.createElement("div");

        card.style.cssText = `
            border: 1px solid #d6deea;
            border-radius: 10px;
            padding: 16px;
            margin-bottom: 12px;
        `;

        const title = document.createElement("h3");
        title.textContent = schedule.name;

        const info = document.createElement("p");
        info.textContent = `Type: ${schedule.type} | Saved date: ${schedule.date}`;

        const applyButton = document.createElement("button");
        applyButton.textContent = "Apply Schedule";

        applyButton.addEventListener("click", () => {
            applySchedule(schedule);
        });

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.style.marginLeft = "10px";
        deleteButton.style.background = "#b42318";

        deleteButton.addEventListener("click", () => {

            if (!confirm("Delete this saved template?")) {
                return;
            }

            savedSchedules = savedSchedules.filter(
                item => item.id !== schedule.id
            );

            localStorage.setItem(
                "gcetSavedSchedules",
                JSON.stringify(savedSchedules)
            );

            renderSavedSchedules();
        });

        card.appendChild(title);
        card.appendChild(info);
        card.appendChild(applyButton);
        card.appendChild(deleteButton);

        container.appendChild(card);
    });
}


// Apply a saved schedule
function applySchedule(schedule) {

    busOperations = JSON.parse(
        JSON.stringify(schedule.buses)
    );

    document.getElementById("scheduleType").value = schedule.type;

    renderBusList();

    document.getElementById("scheduling").scrollIntoView({
        behavior: "smooth"
    });

    alert("Saved schedule applied. Review it before using it.");
}


// Preview schedule
function previewSchedule() {

    const schedule = getCurrentSchedule();

    let message = "DAILY BUS SCHEDULE\n\n";

    buses.forEach(bus => {

        const details = schedule.buses[bus];

        message += `Bus ${bus}: `;

        if (details.operating) {
            message += "OPERATING\n";
        } else if (details.replacement) {
            message += `NOT OPERATING - Board Bus ${details.replacement}\n`;
        } else {
            message += "NOT OPERATING - Replacement not assigned\n";
        }
    });

    alert(message);
}


// Update dashboard statistics
function updateStatistics() {

    const operating = buses.filter(
        bus => busOperations[bus].operating
    ).length;

    const notOperating = buses.length - operating;

    const cards = document.querySelectorAll(".stat-card p");

    cards[0].textContent = buses.length;
    cards[1].textContent = operating;
    cards[2].textContent = notOperating;
    cards[3].textContent = savedSchedules.length;
}


// Initial page setup
renderBusList();
renderSavedSchedules();
