let map;
let markers = [];
let mapInitialized = false;
let mapCenter = { lat: 49.2606, lng: -123.2460 }; // UBC coordinates
let mapZoom = 15; 

function initMap() {
	try {
		// Center on UBC campus
		map = new google.maps.Map(document.getElementById("mapContainer"), {
			zoom: mapZoom,
			center: mapCenter,
			mapTypeId: google.maps.MapTypeId.ROADMAP,
			styles: [
				{
					featureType: "poi",
					elementType: "labels",
					stylers: [{ visibility: "off" }],
				},
			],
		});

		console.log("Map initialized successfully");
		mapInitialized = true;

		// Listen for map changes to preserve state
		map.addListener("center_changed", () => {
			if (mapInitialized) {
				mapCenter = map.getCenter().toJSON();
			}
		});

		map.addListener("zoom_changed", () => {
			if (mapInitialized) {
				mapZoom = map.getZoom();
			}
		});

		// Store map reference in CampusExplorer if available
		if (window.CampusExplorer) {
			CampusExplorer.map = map;
		}

		// Try to load rooms if datasets are available
		loadRoomsAndAddMarkers();
	} catch (error) {
		console.error('Error initializing map:', error);
		showMessage('Failed to initialize map', 'error');
	}
}

async function loadRoomsAndAddMarkers() {
	try {
		console.log('Checking for rooms data...');

		// Check if rooms dataset exists
		const hasRooms = await checkForRoomsDataset();
		if (!hasRooms) {
			console.log('No rooms dataset available for map');
			return;
		}

		const roomsResponse = await getAllRooms();

		if (roomsResponse.result && roomsResponse.result.length > 0) {
			console.log(`Loaded ${roomsResponse.result.length} rooms for map`);
			addBuildingMarkers(roomsResponse.result);
		} else {
			console.log('No rooms data found for map');
		}
	} catch (error) {
		console.error('Error loading rooms for map:', error);
		// Don't show error message here as it might be called before datasets are uploaded
	}
}

function addBuildingMarkers(rooms) {
	// Clear existing markers
	clearMapMarkers();

	if (!map) {
		console.error("Map not initialized");
		return;
	}

	const buildings = groupRoomsByBuilding(rooms);
	console.log(`Adding markers for ${buildings.length} buildings`);

	buildings.forEach((building) => {
		const marker = new google.maps.Marker({
			position: { lat: building.lat, lng: building.lon },
			map: map,
			title: building.fullname,
			icon: {
				url: createBuildingIcon(),
				scaledSize: new google.maps.Size(40, 40),
				anchor: new google.maps.Point(20, 40),
			},
		});

		const infoWindow = new google.maps.InfoWindow({
			content: createInfoWindowContent(building),
		});

		marker.addListener("click", () => {
			// Close any open info windows
			markers.forEach((m) => {
				if (m.infoWindow) {
					m.infoWindow.close();
				}
			});

			infoWindow.open(map, marker);
		});

		// Store the info window reference
		marker.infoWindow = infoWindow;
		markers.push(marker);
	});

	// Only adjust bounds if this is the first time loading markers
	// or if the user is still at the default center
	const currentCenter = map.getCenter();
	const isAtDefaultCenter =
		Math.abs(currentCenter.lat() - 49.2606) < 0.001 && Math.abs(currentCenter.lng() - -123.246) < 0.001;

	if (markers.length > 0 && (isAtDefaultCenter || markers.length === buildings.length)) {
		const bounds = new google.maps.LatLngBounds();
		markers.forEach((marker) => {
			bounds.extend(marker.getPosition());
		});

		// Only fit bounds if we're at default position or this is initial load
		if (isAtDefaultCenter) {
			map.fitBounds(bounds);

			// Set a maximum zoom level
			google.maps.event.addListenerOnce(map, "bounds_changed", function () {
				if (map.getZoom() > 16) {
					map.setZoom(16);
				}
				// Update stored zoom after auto-fit
				mapZoom = map.getZoom();
			});
		}
	}
}

function createBuildingIcon() {
	// Create a custom marker icon for buildings
	const svg = `
		<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">
			<circle cx="20" cy="20" r="18" fill="#003366" stroke="#ffffff" stroke-width="2"/>
			<rect x="12" y="10" width="16" height="20" fill="white"/>
			<rect x="14" y="12" width="3" height="3" fill="#003366"/>
			<rect x="18" y="12" width="3" height="3" fill="#003366"/>
			<rect x="23" y="12" width="3" height="3" fill="#003366"/>
			<rect x="14" y="16" width="3" height="3" fill="#003366"/>
			<rect x="18" y="16" width="3" height="3" fill="#003366"/>
			<rect x="23" y="16" width="3" height="3" fill="#003366"/>
			<rect x="14" y="20" width="3" height="3" fill="#003366"/>
			<rect x="18" y="20" width="3" height="3" fill="#003366"/>
			<rect x="23" y="20" width="3" height="3" fill="#003366"/>
		</svg>
	`;

	return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
}

function createInfoWindowContent(building) {
	// Create room selection buttons for the building
	const roomButtons = building.rooms
		.slice(0, 5) // Show max 5 rooms in popup to avoid clutter
		.map(room => {
			const isSelected = window.CampusExplorer && window.CampusExplorer.roomSelector &&
				window.CampusExplorer.roomSelector.selectedRooms.some(r => r.rooms_name === room.rooms_name);

			return `
				<button
					onclick="selectRoomFromMap('${room.rooms_name}')"
					class="map-room-btn ${isSelected ? 'selected' : ''}"
					style="
						margin: 2px;
						padding: 4px 8px;
						border: 1px solid #003366;
						background: ${isSelected ? '#003366' : 'white'};
						color: ${isSelected ? 'white' : '#003366'};
						border-radius: 4px;
						cursor: pointer;
						font-size: 0.8em;
					">
					${room.rooms_number} (${room.rooms_seats})
				</button>
			`;
		}).join('');

	const moreRoomsText = building.rooms.length > 5 ?
		`<p style="font-size: 0.8em; color: #666; margin: 5px 0;">... and ${building.rooms.length - 5} more rooms</p>` : '';

	return `
		<div style="padding: 15px; max-width: 350px; font-family: Arial, sans-serif;">
			<h3 style="margin: 0 0 10px 0; color: #003366; font-size: 1.2em;">${building.fullname}</h3>
			<div style="margin-bottom: 8px;">
				<strong>Code:</strong> <span style="color: #666;">${building.shortname}</span>
			</div>
			<div style="margin-bottom: 8px;">
				<strong>Address:</strong> <span style="color: #666;">${building.address}</span>
			</div>
			<div style="margin-bottom: 12px;">
				<strong>Total Rooms:</strong> <span style="color: #666;">${building.roomCount}</span>
			</div>
			<div style="margin-bottom: 8px;">
				<strong>Quick Select Rooms:</strong>
			</div>
			<div style="margin-bottom: 8px;">
				${roomButtons}
			</div>
			${moreRoomsText}
			<div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #eee; font-size: 0.8em; color: #888;">
				Click room buttons to select/deselect. Room format: Number (Seats)
			</div>
		</div>
	`;
}

function clearMapMarkers() {
	markers.forEach(marker => {
		if (marker.infoWindow) {
			marker.infoWindow.close();
		}
		marker.setMap(null);
	});
	markers = [];
}

// Handle window resize for map
function handleMapResize() {
	if (map && mapInitialized) {
		// Store current state before resize
		const currentCenter = map.getCenter();
		const currentZoom = map.getZoom();

		google.maps.event.trigger(map, "resize");

		// Restore the view after resize
		if (currentCenter) {
			map.setCenter(currentCenter);
			map.setZoom(currentZoom);
		}
	}
}

// Function to refresh map when new datasets are loaded
function refreshMapWithNewData() {
	if (markers.length === 0) {
        loadRoomsAndAddMarkers();
    }
}

// Global function to handle room selection from map markers
window.selectRoomFromMap = function(roomName) {
	console.log('Selecting room from map:', roomName);

	// Find the room selector
	const roomSelector = window.CampusExplorer?.roomSelector;
	if (!roomSelector) {
		console.error('Room selector not available');
		return;
	}

	// Find the room object
	const room = roomSelector.allRooms.find(r => r.rooms_name === roomName);
	if (!room) {
		console.error('Room not found:', roomName);
		return;
	}

	// Check if room is already selected
	const isCurrentlySelected = roomSelector.selectedRooms.some(r => r.rooms_name === roomName);

	// Toggle selection
	if (isCurrentlySelected) {
		// Deselect room
		roomSelector.selectedRooms = roomSelector.selectedRooms.filter(r => r.rooms_name !== roomName);
		window.CampusExplorer.selectedRooms.delete(roomName);

		// Update checkbox in UI
		const checkbox = document.querySelector(`input[value="${roomName}"]`);
		if (checkbox) {
			checkbox.checked = false;
		}
	} else {
		// Select room (if under limit)
		if (roomSelector.selectedRooms.length >= 5) {
			showMessage('Maximum 5 rooms can be selected', 'error');
			return;
		}

		roomSelector.selectedRooms.push(room);
		window.CampusExplorer.selectedRooms.add(roomName);

		// Update checkbox in UI
		const checkbox = document.querySelector(`input[value="${roomName}"]`);
		if (checkbox) {
			checkbox.checked = true;
		}
	}

	// Update displays
	roomSelector.updateSelectedRoomsDisplay();
	roomSelector.updateWalkingTimes();

	// Refresh the info window to show updated selection state
	setTimeout(() => {
		// Find and refresh the open info window
		markers.forEach(marker => {
			if (marker.infoWindow && marker.infoWindow.getMap()) {
				// Get the building for this marker
				const buildings = groupRoomsByBuilding(roomSelector.allRooms);
				const building = buildings.find(b => b.lat === marker.getPosition().lat() && b.lon === marker.getPosition().lng());
				if (building) {
					marker.infoWindow.setContent(createInfoWindowContent(building));
				}
			}
		});
	}, 100);
};
