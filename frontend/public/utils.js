// Get all rooms from any available rooms dataset
async function getAllRooms() {
	try {
		console.log('getAllRooms: Starting to fetch rooms...');

		// First, get list of available datasets
		const datasetsResponse = await getDatasets();
		if (!datasetsResponse.result) {
			throw new Error('No datasets available');
		}

		console.log('getAllRooms: Available datasets:', datasetsResponse.result);

		// Find the first rooms dataset
		const roomsDataset = datasetsResponse.result.find(dataset => dataset.kind === 'rooms');
		if (!roomsDataset) {
			throw new Error('No rooms dataset found');
		}

		const datasetId = roomsDataset.id;
		console.log(`getAllRooms: Using dataset ID: ${datasetId}`);

		// Query all rooms from this dataset
		const query = {
			"WHERE": {},
			"OPTIONS": {
				"COLUMNS": [
					`${datasetId}_fullname`,
					`${datasetId}_shortname`,
					`${datasetId}_number`,
					`${datasetId}_name`,
					`${datasetId}_address`,
					`${datasetId}_lat`,
					`${datasetId}_lon`,
					`${datasetId}_seats`,
					`${datasetId}_type`,
					`${datasetId}_furniture`,
					`${datasetId}_href`
				]
			}
		};

		console.log('getAllRooms: Sending query:', query);

		const response = await fetch('/query', {
			method: 'POST',
			headers: {'Content-Type': 'application/json'},
			body: JSON.stringify(query)
		});

		if (!response.ok) {
			const errorResult = await response.json();
			console.error('getAllRooms: Query failed:', errorResult);
			throw new Error(`HTTP error! status: ${response.status}, message: ${errorResult.error}`);
		}

		const result = await response.json();
		console.log(`getAllRooms: Query successful, got ${result.result.length} rooms`);

		// Transform the results to match the expected format
		const transformedResult = {
			result: result.result.map(room => ({
				rooms_fullname: room[`${datasetId}_fullname`],
				rooms_shortname: room[`${datasetId}_shortname`],
				rooms_number: room[`${datasetId}_number`],
				rooms_name: room[`${datasetId}_name`],
				rooms_address: room[`${datasetId}_address`],
				rooms_lat: room[`${datasetId}_lat`],
				rooms_lon: room[`${datasetId}_lon`],
				rooms_seats: room[`${datasetId}_seats`],
				rooms_type: room[`${datasetId}_type`],
				rooms_furniture: room[`${datasetId}_furniture`],
				rooms_href: room[`${datasetId}_href`]
			}))
		};

		console.log('getAllRooms: Transformation complete');
		return transformedResult;
	} catch (error) {
		console.error('Error in getAllRooms:', error);
		throw error;
	}
}

async function getDatasets() {
	const response = await fetch('/datasets');
	if (!response.ok) {
		throw new Error(`HTTP error! status: ${response.status}`);
	}
	return await response.json();
}

// Helper Functions
function calculateWalkingTime(room1, room2) {
	// Same building = 2 minutes
	if (room1.rooms_shortname === room2.rooms_shortname) {
		return 2;
	}

	// Different buildings - calculate based on coordinates
	const distance = getDistanceFromLatLonInKm(
		room1.rooms_lat, room1.rooms_lon,
		room2.rooms_lat, room2.rooms_lon
	);

	// Assume walking speed of 5 km/h
	const walkingTimeHours = distance / 5;
	const walkingTimeMinutes = Math.round(walkingTimeHours * 60);

	// Minimum 5 minutes between buildings
	return Math.max(5, walkingTimeMinutes);
}

function getDistanceFromLatLonInKm(lat1, lon1, lat2, lon2) {
	const R = 6371; // Radius of the earth in km
	const dLat = deg2rad(lat2 - lat1);
	const dLon = deg2rad(lon2 - lon1);
	const a =
		Math.sin(dLat/2) * Math.sin(dLat/2) +
		Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
		Math.sin(dLon/2) * Math.sin(dLon/2);
	const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
	const d = R * c; // Distance in km
	return d;
}

function deg2rad(deg) {
	return deg * (Math.PI/180);
}

function groupRoomsByBuilding(rooms) {
	const buildingMap = new Map();

	rooms.forEach(room => {
		const key = room.rooms_shortname;
		if (!buildingMap.has(key)) {
			buildingMap.set(key, {
				fullname: room.rooms_fullname,
				shortname: room.rooms_shortname,
				address: room.rooms_address,
				lat: room.rooms_lat,
				lon: room.rooms_lon,
				roomCount: 0,
				rooms: []
			});
		}
		const building = buildingMap.get(key);
		building.roomCount++;
		building.rooms.push(room);
	});

	return Array.from(buildingMap.values());
}

function showMessage(message, type = 'info') {
	const messageDiv = document.getElementById('messageContainer');
	if (messageDiv) {
		messageDiv.textContent = message;
		messageDiv.className = `message ${type}`;
		messageDiv.style.display = 'block';

		// Auto-hide after 5 seconds for non-error messages
		if (type !== 'error') {
			setTimeout(() => {
				messageDiv.style.display = 'none';
			}, 5000);
		}
	}
}

// Check if datasets are available
async function checkForRoomsDataset() {
	try {
		const datasetsResponse = await getDatasets();
		const hasRoomsDataset = datasetsResponse.result.some(dataset => dataset.kind === 'rooms');

		if (!hasRoomsDataset) {
			showMessage('No rooms dataset found. Please upload a rooms.zip file to use Campus Explorer.', 'warning');
			return false;
		} else {
			console.log('Rooms dataset found');
			return true;
		}
	} catch (error) {
		console.error('Error checking datasets:', error);
		showMessage('Failed to connect to server', 'error');
		return false;
	}
}
