const SUPABASE_URL = "https://sdwtgidjlogpgviowqui.supabase.co";
const SUPABASE_KEY = "sb_publishable_N637IdGQB-9EBCPrBblWwQ_ehaOaEFt";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

const boxContainer = document.getElementById("box-container");
const nameContainer = document.getElementById("name-container");

const roomCodeBox = document.getElementById("room-code"); 
const enterRoomButton = document.getElementById("enter-room-btn");
const confirmNameButton =
    document.getElementById("confirm-name-btn");
const nameBox = document.getElementById("name-box");
    
const roomLobby = document.getElementById("room-lobby");
const leaveRoomButton =
    document.getElementById("leave-room-btn");
    
const playerList = document.getElementById("player-list");

let roomChannel = null;

async function createGuest() {
    // ตรวจสอบ Session
    const { data: { session } } =
        await supabaseClient.auth.getSession();

    // ถ้ามี Session เดิม
    if (session) {
        return {
            id: session.user.id,
            error: null
        };
    }

    // ถ้าไม่มี Session ให้สร้าง Guest
    const { data, error } =
        await supabaseClient.auth.signInAnonymously();

    // ตรวจสอบ Error
    if (error) {
        return {
            id: null,
            error: error.message
        };
    }

    // ส่ง ID กลับ
    return {
        id: data.user.id,
        error: null
    };
}

const player = {
    id: null,
    name: null,
    status: "waiting",
    roomID: null,
    roomCode: null
};

async function createRoom() {
    const result = await createGuest();

    if (result.error) {
        console.log("Guest creation failed");
        return;
    }

    player.id = result.id;
    
    const { data, error } = await supabaseClient
        .rpc("create_room");
    
    if (error) {
        console.log("Room creation failed:", error.message);
        return;
    }

    const room = data[0];

    player.roomId = room.room_id;
    player.roomCode = room.room_code;
    
    player.roomId = data.id;
    player.roomCode = data.room_code;
}
createRoom();

async function joinRoom(roomCode) {
    const result = await createGuest();

    if (result.error) {
        console.log("Guest creation failed");
        return;
    }

    player.id = result.id;

    const { data, error } = await supabaseClient
        .rpc("join_room", {
            _room_code: roomCode
        });

    if (error) {
        console.log("Join Room Failed:", error.message);
        return;
    }

    const room = data[0];

    player.roomId = room.room_id;
    player.roomCode = room.room_code;
    player.status = room.player_status;
    
    boxContainer.style.display = "none";
    nameContainer.style.display = "flex";
}

async function setPlayerName() {
    const playerName = nameBox.value.trim();

    if (playerName === "") {
        console.log("Please enter your name");
        return;
    }

    const { error } = await supabaseClient
        .rpc("set_player_name", {
            _room_id: player.roomId,
            _player_name: playerName
        });

    if (error) {
        console.log("Set Player Name Failed:", error.message);
        return;
    }

    player.name = playerName;

    nameContainer.style.display = "none";
    roomLobby.style.display = "flex";

    await loadPlayers();
    subscribeToRoom();
}

async function leaveRoom() {
    console.log("Player ID:", player.id);
    console.log("Room ID:", player.roomId);

    const { data: before, error: checkError } =
        await supabaseClient
            .from("room_players")
            .select("*")
            .eq("room_id", player.roomId)
            .eq("player_id", player.id);

    if (checkError) {
        console.log("Check Failed:", checkError.message);
        return;
    }

    console.log("Before Leave:", before);

    const { error } = await supabaseClient
        .rpc("leave_room", {
            _room_id: player.roomId
        });

    if (error) {
        console.log("Leave Room Failed:", error.message);
        return;
    }

    const { data: after, error: afterError } =
        await supabaseClient
            .from("room_players")
            .select("*")
            .eq("room_id", player.roomId)
            .eq("player_id", player.id);

    if (afterError) {
        console.log("After Check Failed:", afterError.message);
        return;
    }

    console.log("After Leave:", after);

    player.roomId = null;
    player.roomCode = null;
    player.status = "waiting";
    player.name = null;

    roomLobby.style.display = "none";
    boxContainer.style.display = "flex";
}



async function loadPlayers() {
    const { data, error } = await supabaseClient
        .from("room_players")
        .select("player_id, player_name, status, joined_at")
        .eq("room_id", player.roomId)
        .order("joined_at", { ascending: true });

    if (error) {
        console.log("Load Players Failed:", error.message);
        return;
    }

    playerList.innerHTML = "";

    data.forEach((member) => {
        const playerCard = document.createElement("div");

        playerCard.classList.add("player-card");

        playerCard.textContent =
            member.player_name || "Waiting for name...";

        playerList.appendChild(playerCard);
    });
}


async function startGame() {
    const roomCode = roomCodeBox.value.trim().toUpperCase();

    if (roomCode === "") {
        console.log("Please enter Room Code");
        return;
    }
    await joinRoom(roomCode);
}

function subscribeToRoom() {
    if (roomChannel) {
        supabaseClient.removeChannel(roomChannel);
    }

    roomChannel = supabaseClient
        .channel("room-" + player.roomId)
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "room_players"
            },
            (payload) => {
                const changedRoomId =
                    payload.new?.room_id ||
                    payload.old?.room_id;

                if (changedRoomId === player.roomId) {
                    loadPlayers();
                }
            }
        )
        .subscribe((status) => {
            console.log("Realtime Status:", status);
        });
}

enterRoomButton.addEventListener("click", startGame);
confirmNameButton.addEventListener("click", setPlayerName);
leaveRoomButton.addEventListener("click", leaveRoom)

document.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        startGame();
    }
});

//WU5YTT
