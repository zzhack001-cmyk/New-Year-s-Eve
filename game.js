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
    roomId: null,
    roomCode: null
};

const savedRoomKey = "new_years_eve_room";

// สร้างห้อง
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

    const room = Array.isArray(data) ? data[0] : data;

    player.roomId = room.room_id;
    player.roomCode = room.room_code;

    localStorage.setItem(savedRoomKey, JSON.stringify({
        roomId: player.roomId,
        roomCode: player.roomCode
    }));

    boxContainer.style.display = "none";
    nameContainer.style.display = "flex";
}

// เข้าห้อง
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

    const room = Array.isArray(data) ? data[0] : data;

    player.roomId = room.room_id;
    player.roomCode = room.room_code;
    player.status = room.player_status;

    localStorage.setItem(savedRoomKey, JSON.stringify({
        roomId: player.roomId,
        roomCode: player.roomCode
    }));

    boxContainer.style.display = "none";
    nameContainer.style.display = "flex";
}

// ตั้งชื่อผู้เล่น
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

// กลับเข้าห้องเดิมหลังรีเฟรช
async function restoreRoom() {
    const savedRoom = localStorage.getItem(savedRoomKey);

    if (!savedRoom) {
        return;
    }

    try {
        const room = JSON.parse(savedRoom);

        const result = await createGuest();

        if (result.error) {
            console.log("Session Restore Failed");
            return;
        }

        player.id = result.id;
        player.roomId = room.roomId;
        player.roomCode = room.roomCode;

        const { data, error } = await supabaseClient
            .from("room_players")
            .select("player_name, status")
            .eq("room_id", player.roomId)
            .eq("player_id", player.id)
            .maybeSingle();

        if (error || !data) {
            console.log("Previous room not found");

            localStorage.removeItem(savedRoomKey);
            player.roomId = null;
            player.roomCode = null;

            return;
        }

        player.name = data.player_name;
        player.status = data.status;

        boxContainer.style.display = "none";

        if (!player.name) {
            nameContainer.style.display = "flex";
            return;
        }

        nameContainer.style.display = "none";
        roomLobby.style.display = "flex";

        const displayRoomCode =
            document.getElementById("display-room-code");

        if (displayRoomCode) {
            displayRoomCode.textContent = player.roomCode;
        }

        await loadPlayers();
        subscribeToRoom();

        console.log("Room Restored Successfully");

    } catch (error) {
        console.log("Restore Room Failed:", error);
        localStorage.removeItem(savedRoomKey);
    }
}

// ออกจากห้อง
async function leaveRoom() {
    const { error } = await supabaseClient
        .rpc("leave_room", {
            _room_id: player.roomId
        });

    if (error) {
        console.log("Leave Room Failed:", error.message);
        return;
    }

    if (roomChannel) {
        await supabaseClient.removeChannel(roomChannel);
        roomChannel = null;
    }

    localStorage.removeItem(savedRoomKey);

    player.id = null;
    player.name = null;
    player.status = "waiting";
    player.roomId = null;
    player.roomCode = null;

    roomLobby.style.display = "none";
    boxContainer.style.display = "flex";
}

// โหลดรายชื่อผู้เล่น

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
        playerCard.dataset.playerId = member.player_id;

        const emojiDisplay = document.createElement("div");
        emojiDisplay.classList.add("player-emoji");

        const playerName = document.createElement("div");
        playerName.classList.add("player-name");
        playerName.textContent =
            member.player_name || "Waiting for name...";

        playerCard.appendChild(emojiDisplay);
        playerCard.appendChild(playerName);

        playerList.appendChild(playerCard);
    });
}

// เข้าห้องผ่านช่องกรอกรหัส
async function startGame() {
    const roomCode = roomCodeBox.value.trim().toUpperCase();

    if (roomCode === "") {
        console.log("Please enter Room Code");
        return;
    }

    await joinRoom(roomCode);
}

// Realtime

function subscribeToRoom() {
    if (roomChannel) {
        supabaseClient.removeChannel(roomChannel);
    }

    roomChannel = supabaseClient
        .channel("room-" + player.roomId, {
            config: {
                broadcast: {
                    self: false
                }
            }
        })
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "room_players"
            },
            () => {
                loadPlayers();
            }
        )
        .on(
            "broadcast",
            {
                event: "player-emoji"
            },
            ({ payload }) => {
                showPlayerEmoji(
                    payload.playerId,
                    payload.emoji
                );
            }
        )
        .subscribe((status) => {
            console.log("Realtime Status:", status);
        });
}



const emojiButton = document.getElementById("emoji-button");
const emojiPanel = document.getElementById("emoji-panel");

const emojiTimers = new Map();

// เปิดและปิดแผง Emoji
emojiButton.addEventListener("click", () => {
    const isHidden =
        getComputedStyle(emojiPanel).display === "none";

    emojiPanel.style.display = isHidden ? "grid" : "none";
});

// เลือก Emoji และส่งให้เพื่อน
document.querySelectorAll(".emoji-option").forEach((button) => {
    button.addEventListener("click", async () => {
        const emoji = button.textContent;

        if (!roomChannel) {
            console.log("Room Channel Not Ready");
            return;
        }

        // แสดง Emoji เหนือการ์ดของตัวเองทันที
        showPlayerEmoji(player.id, emoji);

        // ส่ง Emoji ให้ผู้เล่นคนอื่น
        const { error } = await roomChannel.send({
            type: "broadcast",
            event: "player-emoji",
            payload: {
                playerId: player.id,
                emoji: emoji
            }
        });

        if (error) {
            console.log("Emoji Send Failed:", error);
        }

        emojiPanel.style.display = "none";
    });
});

// แสดง Emoji เหนือการ์ดผู้เล่น
function showPlayerEmoji(playerId, emoji) {
    const playerCard = [...playerList.children].find(
        (card) => card.dataset.playerId === playerId
    );

    if (!playerCard) {
        return;
    }

    const emojiDisplay =
        playerCard.querySelector(".player-emoji");

    if (!emojiDisplay) {
        return;
    }

    clearTimeout(emojiTimers.get(playerId));

    emojiDisplay.textContent = emoji;
    emojiDisplay.classList.remove("emoji-animation");

    // เริ่ม Animation ใหม่
    void emojiDisplay.offsetWidth;

    emojiDisplay.classList.add("emoji-animation");

    const timer = setTimeout(() => {
        emojiDisplay.textContent = "";
        emojiDisplay.classList.remove("emoji-animation");
        emojiTimers.delete(playerId);
    }, 2000);

    emojiTimers.set(playerId, timer);
}


// ปุ่มต่าง ๆ
enterRoomButton.addEventListener("click", startGame);
confirmNameButton.addEventListener("click", setPlayerName);
leaveRoomButton.addEventListener("click", leaveRoom);

// กด Enter เพื่อเข้าห้อง
document.addEventListener("keydown", (event) => {
    if (
        event.key === "Enter" &&
        document.activeElement === roomCodeBox
    ) {
        startGame();
    }
});

// ตรวจสอบห้องเดิมเมื่อเปิดเว็บ
restoreRoom();

//6L4CC9
