class RoomSelector {
	constructor() {
		this.selectedRooms = [];
		this.maxRooms = 5;
		this.allRooms = [];
		this.loadRoomsData();
	}

	async loadRoomsData() {
		try {
			console.log("RoomSelector: Starting to load rooms data...");

			// Check if any rooms dataset exists
			const hasRooms = await checkForRoomsDataset();
			if (!hasRooms) {
				console.log("RoomSelector: No rooms dataset found");
				this.populateRoomList([]);
				return;
			}

			console.log("RoomSelector: Rooms dataset found, fetching rooms...");
			const roomsResponse = await getAllRooms();
			this.allRooms = roomsResponse.result || [];

			console.log(`RoomSelector: Loaded ${this.allRooms.length} rooms`);
			this.populateRoomList(this.allRooms);

			// Update map if rooms are available
			if (this.allRooms.length > 0) {
				console.log("RoomSelector: Updating map with rooms...");
				loadRoomsAndAddMarkers();
			}
		} catch (error) {
			console.error("RoomSelector: Error loading rooms data:", error);
			showMessage("Failed to load rooms data. Please upload a rooms dataset.", "error");
			this.populateRoomList([]);
		}
	}

	populateRoomList(rooms) {
		const container = document.getElementById("roomList");
		if (!container) return;

		if (rooms.length === 0) {
			container.innerHTML = "<p>Upload a rooms dataset to see buildings and rooms...</p>";
			return;
		}

		container.innerHTML = "";

		// Group by building for better UX
		const buildings = groupRoomsByBuilding(rooms);

		buildings.forEach((building) => {
			const buildingDiv = this.createBuildingSection(building);
			container.appendChild(buildingDiv);
		});
	}

	createBuildingSection(building) {
		const buildingDiv = document.createElement("div");
		buildingDiv.className = "building-section";

		// Building header (clickable to expand/collapse)
		const header = document.createElement("h4");
		header.textContent = `${building.fullname} (${building.shortname}) - ${building.roomCount} rooms`;
		header.className = "building-header";
		header.onclick = () => this.toggleBuilding(buildingDiv);

		// Room list for this building (initially collapsed)
		const roomList = document.createElement("div");
		roomList.className = "room-list collapsed";

		building.rooms.forEach((room) => {
			const roomCheckbox = this.createRoomCheckbox(room);
			roomList.appendChild(roomCheckbox);
		});

		buildingDiv.appendChild(header);
		buildingDiv.appendChild(roomList);
		return buildingDiv;
	}

	createRoomCheckbox(room) {
		const label = document.createElement("label");
		label.className = "room-checkbox";

		const checkbox = document.createElement("input");
		checkbox.type = "checkbox";
		checkbox.value = room.rooms_name;
		checkbox.onchange = (event) => this.handleRoomSelection(room, event.target.checked);

		label.appendChild(checkbox);
		label.appendChild(document.createTextNode(` ${room.rooms_name} (${room.rooms_seats} seats)`));

		return label;
	}

	restoreCheckboxStates() {
		this.selectedRooms.forEach((selectedRoom) => {
			const checkbox = document.querySelector(`input[value="${selectedRoom.rooms_name}"]`);
			if (checkbox) {
				checkbox.checked = true;
			}
		});
	}

	toggleBuilding(buildingDiv) {
		const roomList = buildingDiv.querySelector(".room-list");
		if (roomList) {
			roomList.classList.toggle("collapsed");
		}
	}

	handleRoomSelection(room, isSelected) {
		if (isSelected) {
			if (this.selectedRooms.length < this.maxRooms) {
				this.selectedRooms.push(room);
				// Update CampusExplorer selected rooms
				if (window.CampusExplorer) {
					CampusExplorer.selectedRooms.add(room.rooms_name);
				}
			} else {
				// Prevent selection, show message
				event.target.checked = false;
				showMessage("Maximum 5 rooms can be selected", "error");
				return;
			}
		} else {
			this.selectedRooms = this.selectedRooms.filter((r) => r.rooms_name !== room.rooms_name);
			// Update CampusExplorer selected rooms
			if (window.CampusExplorer) {
				CampusExplorer.selectedRooms.delete(room.rooms_name);
			}
		}

		this.updateSelectedRoomsDisplay();
		this.updateWalkingTimes();
	}

	deselectRoom(roomName) {
		this.selectedRooms = this.selectedRooms.filter((r) => r.rooms_name !== roomName);

		if (window.CampusExplorer) {
			CampusExplorer.selectedRooms.delete(roomName);
		}

		const checkbox = document.querySelector(`input[value="${roomName}"]`);
		if (checkbox) {
			checkbox.checked = false;
		}

		this.updateSelectedRoomsDisplay();
		this.updateWalkingTimes();
		this.refreshMapInfoWindows();
	}

	refreshMapInfoWindows() {
		if (typeof markers !== "undefined" && markers.length > 0) {
			setTimeout(() => {
				markers.forEach((marker) => {
					if (marker.infoWindow && marker.infoWindow.getMap()) {
						const buildings = groupRoomsByBuilding(this.allRooms);
						const building = buildings.find(
							(b) =>
								Math.abs(b.lat - marker.getPosition().lat()) < 0.0001 &&
								Math.abs(b.lon - marker.getPosition().lng()) < 0.0001
						);
						if (building) {
							marker.infoWindow.setContent(createInfoWindowContent(building));
						}
					}
				});
			}, 100);
		}
	}

	updateSelectedRoomsDisplay() {
		const container = document.getElementById("selectedRooms");
		const countElement = document.getElementById("selectedCount");

		if (!container || !countElement) return;

		countElement.textContent = `Selected: ${this.selectedRooms.length}/5`;

		if (this.selectedRooms.length === 0) {
			container.innerHTML = `
				<div class="selection-state">
					<h3>🏠 Selected Rooms (0/5)</h3>
					<p class="empty-message">No rooms selected. Click on room checkboxes to select up to 5 rooms.</p>
				</div>
			`;
			return;
		}

		let headerText = "";
		if (this.selectedRooms.length === 1) {
			headerText = "🏠 Selected Room (1/5)";
		} else if (this.selectedRooms.length === 5) {
			headerText = "🏠 Selected Rooms (5/5) - Maximum Reached!";
		} else {
			headerText = `🏠 Selected Rooms (${this.selectedRooms.length}/5)`;
		}

		container.innerHTML = `<h3>${headerText}</h3>`;

		this.selectedRooms.forEach((room, index) => {
			const roomDiv = this.createRoomInfoCard(room, index + 1);
			container.appendChild(roomDiv);
		});
	}

	createRoomInfoCard(room, index) {
		const card = document.createElement("div");
		card.className = "room-card";
		card.innerHTML = `
            <div class="room-header">
                <h4>${index}. ${room.rooms_name}</h4>
                <span class="room-seats-badge">${room.rooms_seats} seats</span>
            </div>
            <div class="room-details">
                <p><strong>Full Name:</strong> ${room.rooms_fullname}</p>
                <p><strong>Short Name:</strong> ${room.rooms_shortname}</p>
                <p><strong>Number:</strong> ${room.rooms_number}</p>
                <p><strong>Address:</strong> ${room.rooms_address}</p>
            </div>
        `;
		return card;
	}

	updateWalkingTimes() {
		const container = document.getElementById("walkingTimes");
		if (!container) return;

		if (this.selectedRooms.length < 2) {
			container.innerHTML = "<p>Select 2 or more rooms to see walking times</p>";
			return;
		}

		container.innerHTML = "<h3>🚶 Walking Times Between Rooms</h3>";

		const times = this.calculateAllWalkingTimes();
		const timesDiv = this.createWalkingTimesDisplay(times);
		container.appendChild(timesDiv);
	}

	calculateAllWalkingTimes() {
		const times = [];

		for (let i = 0; i < this.selectedRooms.length; i++) {
			for (let j = i + 1; j < this.selectedRooms.length; j++) {
				const room1 = this.selectedRooms[i];
				const room2 = this.selectedRooms[j];
				const walkingTime = calculateWalkingTime(room1, room2);
				const sameBuilding = room1.rooms_shortname === room2.rooms_shortname;

				times.push({
					from: room1.rooms_name,
					to: room2.rooms_name,
					time: walkingTime,
					sameBuilding: sameBuilding,
					distance: sameBuilding ? "Same Building" : "Different Buildings",
				});
			}
		}

		// Sort by time for better display
		times.sort((a, b) => a.time - b.time);
		return times;
	}

	createWalkingTimesDisplay(times) {
		const timesContainer = document.createElement("div");
		timesContainer.className = "walking-times";

		times.forEach((time) => {
			const timeDiv = document.createElement("div");
			timeDiv.className = `walking-time ${time.sameBuilding ? "same-building" : "different-building"}`;
			timeDiv.innerHTML = `
                <div class="route-info">
                    <div class="route">${time.from} ↔ ${time.to}</div>
                    <div class="distance-type">${time.distance}</div>
                </div>
                <div class="time-info">
                    <span class="time">${time.time} min</span>
                </div>
            `;
			timesContainer.appendChild(timeDiv);
		});

		return timesContainer;
	}

	// Clear all selections (useful when datasets change)
	clearSelections() {
		this.selectedRooms = [];
		if (window.CampusExplorer) {
			CampusExplorer.selectedRooms.clear();
		}
		this.updateSelectedRoomsDisplay();
		this.updateWalkingTimes();

		// Uncheck all checkboxes
		const checkboxes = document.querySelectorAll('#roomList input[type="checkbox"]');
		checkboxes.forEach((checkbox) => {
			checkbox.checked = false;
		});
	}
}
