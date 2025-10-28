window.CampusExplorer = {
	datasets: new Map(),
	selectedRooms: new Set(),
	roomSelector: null,

	// Initialize the application when DOM is loaded
	init() {
		console.log("Campus Explorer starting...");
		this.setupEventListeners();
		this.loadDatasets();
		this.initializeRoomSelector();
	},

	setupEventListeners() {
		// Handle window resize for map
		window.addEventListener("resize", () => {
			handleMapResize();
		});

		// Refresh data every 10 seconds to check for new datasets
		setInterval(() => {
			this.loadDatasets();
		}, 10000);
	},

	initializeRoomSelector() {
		this.roomSelector = new RoomSelector();
	},

	async loadDatasets() {
		try {
			const response = await fetch("/datasets");
			const result = await response.json();

			if (response.ok) {
				this.updateDatasetsDisplay(result.result);
			} else {
				console.error("Failed to load datasets:", result.error);
			}
		} catch (error) {
			console.error("Error loading datasets:", error);
		}
	},

	updateDatasetsDisplay(datasets) {
		const container = document.getElementById("datasetsContainer");

		if (datasets.length === 0) {
			container.innerHTML =
				'<div class="empty-state">No datasets found. Upload a rooms dataset using curl or Postman.<br><br><strong>Example:</strong><br><code>curl -X PUT "http://localhost:4321/dataset/rooms/rooms" --data-binary @rooms.zip</code></div>';
			return;
		}

		container.innerHTML = "";
		const grid = document.createElement("div");
		grid.className = "datasets-grid";

		datasets.forEach((dataset) => {
			const card = document.createElement("div");
			card.className = "dataset-card";
			card.innerHTML = `
				<div class="dataset-info">
					<span class="dataset-name">${dataset.id}</span>
					<span class="dataset-type">${dataset.kind}</span>
				</div>
				<div class="dataset-stats">${dataset.numRows} items</div>
				<button class="remove-btn" onclick="CampusExplorer.removeDataset('${dataset.id}')">
					Remove
				</button>
			`;
			grid.appendChild(card);

			// Store dataset info
			this.datasets.set(dataset.id, dataset);
		});

		container.appendChild(grid);

		// Force reload room selector when datasets change
		if (datasets.some((d) => d.kind === "rooms")) {
			console.log("Rooms dataset detected, reloading room selector...");
			if (this.roomSelector) {
				setTimeout(() => {
					const currentSelections = [...this.roomSelector.selectedRooms];

					this.roomSelector.loadRoomsData().then(() => {
						this.restoreRoomSelections(currentSelections);
					});
				}, 500); // Small delay to ensure everything is ready
			}
		}
	},

	restoreRoomSelections(previousSelections) {
		if (!this.roomSelector || previousSelections.length === 0) return;
		this.roomSelector.selectedRooms = [];
		this.selectedRooms.clear();

		// Try to restore each previously selected room
		previousSelections.forEach((prevRoom) => {
			const matchingRoom = this.roomSelector.allRooms.find((room) => room.rooms_name === prevRoom.rooms_name);

			if (matchingRoom && this.roomSelector.selectedRooms.length < 5) {
				this.roomSelector.selectedRooms.push(matchingRoom);
				this.selectedRooms.add(matchingRoom.rooms_name);
			}
		});

		// Update displays and restore checkbox states
		this.roomSelector.updateSelectedRoomsDisplay();
		this.roomSelector.updateWalkingTimes();
		this.roomSelector.restoreCheckboxStates();
	},

	async removeDataset(id) {
		if (!confirm(`Are you sure you want to remove dataset '${id}'?`)) {
			return;
		}

		try {
			const response = await fetch(`/dataset/${id}`, {
				method: "DELETE",
			});

			const result = await response.json();

			if (response.ok) {
				showMessage(`Dataset '${id}' removed successfully`, "success");
				this.datasets.delete(id);
				await this.loadDatasets();

				// Reload room selector
				if (this.roomSelector) {
                    this.roomSelector.clearSelections();
					this.roomSelector.loadRoomsData();
				}

				// Refresh map
				refreshMapWithNewData();
			} else {
				showMessage(`Failed to remove dataset: ${result.error}`, "error");
			}
		} catch (error) {
			console.error("Error removing dataset:", error);
			showMessage(`Error removing dataset: ${error.message}`, "error");
		}
	},
};

// Global function to clear all room selections
window.clearAllSelections = function() {
	const roomSelector = window.CampusExplorer?.roomSelector;
	if (roomSelector) {
		roomSelector.clearSelections();
	}
};

// Global function to deselect a specific room
window.deselectRoom = function(roomName) {
	const roomSelector = window.CampusExplorer?.roomSelector;
	if (!roomSelector) {
		console.error('Room selector not available');
		return;
	}

	roomSelector.deselectRoom(roomName);
};

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', async () => {
	try {
		// Initialize CampusExplorer
		CampusExplorer.init();
		console.log('Application initialized successfully');
	} catch (error) {
		console.error('Error initializing application:', error);
		showMessage('Failed to initialize application', 'error');
	}
});
