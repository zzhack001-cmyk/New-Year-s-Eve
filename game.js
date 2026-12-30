/* =================================
   SUPABASE CONNECTION
================================= */

const SUPABASE_URL = "https://sdwtgidjlogpgviowqui.supabase.co";
const SUPABASE_KEY = "sb_publishable_N637IdGQB-9EBCPrBblWwQ_ehaOaEFt";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);


/* =================================
   ELEMENTS
================================= */

const homeContainer =
    document.getElementById("home-container");

const nameBox =
    document.getElementById("name-box");

const roomCodeBox =
    document.getElementById("room-code");

const createRoomButton =
    document.getElementById("create-room-btn");

const enterRoomButton =
    document.getElementById("enter-room-btn");

const homeMessage =
    document.getElementById("home-message");

const roomLobby =
    document.getElementById("room-lobby");

const playerList =
    document.getElementById("player-list");
    
const readyButton = document.getElementById("ready-btn");
let onlinePlayerIds = new Set();

const leaveRoomButton =
    document.getElementById("leave-room-btn");

const startGameButton =
    document.getElementById("start-game-btn");

const waitingMessage =
    document.getElementById("waiting-message");

const emojiButton =
    document.getElementById("emoji-button");

const emojiPanel =
    document.getElementById("emoji-panel");

const avatarPreview =
    document.getElementById("avatar-preview");

const colorOptions =
    document.querySelectorAll(".color-option");


/* =================================
   PLAYER DATA
================================= */

const player = {
    id: null,
    name: null,
    status: "waiting",
    roomId: null,
    roomCode: null,
    avatarType: "cat",
    color: "#4779ED",
    isReady: false
};

const savedRoomKey = "new_years_eve_room";

const allowedColors = [
    "#4779ED",
    "#F0524B",
    "#39B978",
    "#F2C943",
    "#9863E8",
    "#F28D35",
    "#E86FB2",
    "#29B6A6"
];

let roomChannel = null;
let gameId = null;
let isBusy = false;


/* =================================
   CAT AVATAR
================================= */

function createCatAvatar(color) {

    const avatar = document.createElement("div");

    avatar.classList.add("cat-avatar");

    avatar.style.setProperty(
        "--cat-color",
        allowedColors.includes(color)
            ? color
            : "#4779ED"
    );

    avatar.innerHTML = `
        <svg viewBox="0 0 100 100">

            <path
                class="cat-body"
                d="
                    M 15 42
                    L 18 10
                    L 40 25
                    Q 50 20 60 25
                    L 82 10
                    L 85 42
                    Q 94 53 88 72
                    Q 80 92 50 92
                    Q 20 92 12 72
                    Q 6 53 15 42
                    Z
                "
            />

            <circle class="cat-eye" cx="35" cy="53" r="4"/>
            <circle class="cat-eye" cx="65" cy="53" r="4"/>

            <path
                class="cat-nose"
                d="M 46 62 Q 50 58 54 62 Q 50 68 46 62"
            />

            <path
                class="cat-mouth"
                d="M 50 66 L 50 71 Q 44 77 40 72 M 50 71 Q 56 77 60 72"
            />

            <path
                class="cat-whisker"
                d="
                    M 8 59 L 25 62
                    M 9 70 L 25 68
                    M 92 59 L 75 62
                    M 91 70 L 75 68
                "
            />

        </svg>
    `;

    return avatar;
}


/* =================================
   AVATAR COLOR
================================= */

function updateAvatarPreview() {

    avatarPreview.innerHTML = "";

    avatarPreview.appendChild(
        createCatAvatar(player.color)
    );
}

function selectColor(color) {

    if (!allowedColors.includes(color)) {
        return;
    }

    player.color = color;

    colorOptions.forEach((button) => {

        button.classList.toggle(
            "selected",
            button.dataset.color === color
        );

    });

    updateAvatarPreview();
}

colorOptions.forEach((button) => {

    button.addEventListener("click", () => {
        selectColor(button.dataset.color);
    });

});

selectColor("#4779ED");


/* =================================
   GUEST AUTHENTICATION
================================= */

async function createGuest() {

    const {
        data: { session }
    } = await supabaseClient.auth.getSession();

    if (session) {

        return {
            id: session.user.id,
            error: null
        };
    }

    const { data, error } =
        await supabaseClient.auth.signInAnonymously();

    if (error) {

        return {
            id: null,
            error: error.message
        };
    }

    return {
        id: data.user.id,
        error: null
    };
}


/* =================================
   CHECK HOME INPUT
================================= */

function validateHomeInput() {

    const playerName = nameBox.value.trim();

    if (playerName === "") {

        homeMessage.textContent = "กรุณากรอกชื่อก่อน";
        nameBox.focus();

        return null;
    }

    return playerName;
}


/* =================================
   SAVE PROFILE
================================= */

async function savePlayerProfile(playerName) {

    const { error: nameError } = await supabaseClient
        .rpc("set_player_name", {
            _room_id: player.roomId,
            _player_name: playerName
        });

    if (nameError) {

        console.log("Set Player Name Failed:", nameError.message);

        return false;
    }

    const { error: avatarError } = await supabaseClient
        .rpc("set_player_avatar", {
            _room_id: player.roomId,
            _avatar_type: "cat",
            _player_color: player.color
        });

    if (avatarError) {

        console.log("Set Player Avatar Failed:", avatarError.message);

        return false;
    }

    player.name = playerName;
    player.avatarType = "cat";

    return true;
}


/* =================================
   ENTER LOBBY
================================= */

async function enterLobby() {

    homeContainer.style.display = "none";
    roomLobby.style.display = "flex";

    document.getElementById("display-room-code").textContent =
        player.roomCode;

    await loadPlayers();

    subscribeToRoom();
}


/* =================================
   CREATE ROOM
================================= */

async function createRoom() {

    if (isBusy) return;

    const playerName = validateHomeInput();

    if (!playerName) return;

    isBusy = true;

    createRoomButton.disabled = true;
    createRoomButton.textContent = "กำลังสร้างห้อง...";

    try {

        const result = await createGuest();

        if (result.error) {
            throw new Error(result.error);
        }

        player.id = result.id;

        const { data, error } = await supabaseClient
            .rpc("create_room");

        if (error) {
            throw error;
        }

        const room = Array.isArray(data) ? data[0] : data;

        player.roomId = room.room_id;
        player.roomCode = room.room_code;

        const saved = await savePlayerProfile(playerName);

        if (!saved) {
            throw new Error("บันทึกข้อมูลผู้เล่นไม่สำเร็จ");
        }

        localStorage.setItem(
            savedRoomKey,
            JSON.stringify({
                roomId: player.roomId,
                roomCode: player.roomCode
            })
        );

        await enterLobby();

    } catch (error) {

        console.log("Create Room Failed:", error.message);

        homeMessage.textContent =
            "สร้างห้องไม่สำเร็จ: " + error.message;

    } finally {

        isBusy = false;

        createRoomButton.disabled = false;
        createRoomButton.innerHTML = "<span>＋</span> สร้างห้อง";

    }
}


/* =================================
   JOIN ROOM
================================= */

async function joinRoom() {

    if (isBusy) return;

    const playerName = validateHomeInput();

    if (!playerName) return;

    const roomCode = roomCodeBox.value.trim().toUpperCase();

    if (roomCode === "") {

        homeMessage.textContent = "กรุณากรอกรหัสห้อง";

        roomCodeBox.focus();

        return;
    }

    isBusy = true;

    enterRoomButton.disabled = true;
    enterRoomButton.textContent = "กำลังเข้าร่วม...";

    try {

        const result = await createGuest();

        if (result.error) {
            throw new Error(result.error);
        }

        player.id = result.id;

        const { data, error } = await supabaseClient
            .rpc("join_room", {
                _room_code: roomCode
            });

        if (error) {
            throw error;
        }

        const room = Array.isArray(data) ? data[0] : data;

        player.roomId = room.room_id;
        player.roomCode = room.room_code;
        player.status = room.player_status;

        const saved = await savePlayerProfile(playerName);

        if (!saved) {
            throw new Error("บันทึกข้อมูลผู้เล่นไม่สำเร็จ");
        }

        localStorage.setItem(
            savedRoomKey,
            JSON.stringify({
                roomId: player.roomId,
                roomCode: player.roomCode
            })
        );

        await enterLobby();

    } catch (error) {

        console.log("Join Room Failed:", error.message);

        homeMessage.textContent =
            "เข้าห้องไม่สำเร็จ: " + error.message;

    } finally {

        isBusy = false;

        enterRoomButton.disabled = false;
        enterRoomButton.textContent = "เข้าร่วม →";

    }
}


/* =================================
   RESTORE ROOM
================================= */

async function restoreRoom() {

    const savedRoom = localStorage.getItem(savedRoomKey);

    if (!savedRoom) {
        return;
    }

    try {

        const room = JSON.parse(savedRoom);

        const result = await createGuest();

        if (result.error) {
            throw new Error(result.error);
        }

        player.id = result.id;
        player.roomId = room.roomId;
        player.roomCode = room.roomCode;

        const { data, error } = await supabaseClient
            .from("room_players")
            .select("player_name, status, player_color, is_ready")
            .eq("room_id", player.roomId)
            .eq("player_id", player.id)
            .maybeSingle();

        if (error || !data) {

            localStorage.removeItem(savedRoomKey);

            player.roomId = null;
            player.roomCode = null;

            return;
        }

        player.name = data.player_name;
        player.status = data.status;
        player.isReady = data.is_ready;

        player.avatarType = "cat";

        player.color = allowedColors.includes(data.player_color)
            ? data.player_color
            : "#4779ED";

        nameBox.value = player.name || "";

        selectColor(player.color);

        // ยืนยันว่า Avatar เป็นแมว
        const { error: avatarError } = await supabaseClient
            .rpc("set_player_avatar", {
                _room_id: player.roomId,
                _avatar_type: "cat",
                _player_color: player.color
            });

        if (avatarError) {
            console.log("Restore Avatar Failed:", avatarError.message);
        }

        await enterLobby();

        console.log("Room Restored Successfully");

    } catch (error) {

        console.log("Restore Room Failed:", error.message);

        localStorage.removeItem(savedRoomKey);

        player.roomId = null;
        player.roomCode = null;
    }
}


/* =================================
   LOAD PLAYERS
================================= */

async function loadPlayers() {
    const { data, error } = await supabaseClient
        .from("room_players")
        .select(`
            player_id,
            player_name,
            status,
            player_color,
            is_ready,
            joined_at
        `)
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
        
        // Emoji
        const emojiDisplay = document.createElement("div");
        emojiDisplay.classList.add("player-emoji");
        
        // Avatar ตัวอักษรแรก
        const avatar = document.createElement("div");
        avatar.classList.add("player-avatar");
        
        const name = member.player_name || "?";
        avatar.textContent = name.trim().charAt(0).toUpperCase();
        
        avatar.style.backgroundColor =
            member.player_color || "#4779ED";
        
        // จุด Online
        const onlineDot = document.createElement("div");
        onlineDot.classList.add("player-online-dot");
        
        if (!onlinePlayerIds.has(member.player_id)) {
            onlineDot.classList.add("offline");
        }
        
        avatar.appendChild(onlineDot);
        
        // ชื่อผู้เล่น
        const playerName = document.createElement("div");
        playerName.classList.add("player-name");
        playerName.textContent =
            member.player_name || "Waiting...";
        
        // Ready Status
        const readyStatus = document.createElement("div");
        readyStatus.classList.add("player-ready-status");
        
        if (member.is_ready) {
            readyStatus.textContent = "READY";
            readyStatus.classList.add("ready");
        } else {
            readyStatus.textContent = "NOT READY";
        }
        
        playerCard.appendChild(emojiDisplay);
        playerCard.appendChild(avatar);
        playerCard.appendChild(playerName);
        playerCard.appendChild(readyStatus);
        
        playerList.appendChild(playerCard);
    });
    
    // เพิ่มช่อง Waiting ให้ครบ 10 คน
    const emptySlots = 10 - data.length;
    
    for (let i = 0; i < emptySlots; i++) {
        const waitingCard = document.createElement("div");
        
        waitingCard.classList.add(
            "player-card",
            "waiting-slot"
        );
        
        waitingCard.innerHTML = `
            <div class="player-name">Waiting...</div>
        `;
        
        playerList.appendChild(waitingCard);
    }
    
    const currentPlayer = data.find(
        member => member.player_id === player.id
    );
    
    if (currentPlayer) {
        player.isReady = currentPlayer.is_ready;
        
        readyButton.textContent =
            player.isReady ? "NOT READY" : "READY";
        
        readyButton.classList.toggle(
            "is-ready",
            player.isReady
        );
    }
    
    await updateStartGameButton();
}


/* =================================
   HOST CHECK
================================= */

async function updateStartGameButton() {
    startGameButton.disabled = true;

    if (!player.roomId || !player.id) {
        return;
    }

    const { data: room, error } = await supabaseClient
        .from("rooms")
        .select("host_id, status")
        .eq("id", player.roomId)
        .single();

    if (error) {
        console.log("Check Host Failed:", error.message);
        return;
    }

    if (room.status !== "waiting") {
        startGameButton.style.display = "none";
        readyButton.style.display = "none";
        return;
    }

    startGameButton.style.display = "block";
    readyButton.style.display = "block";

    const { data: members, error: membersError } =
        await supabaseClient
            .from("room_players")
            .select("is_ready")
            .eq("room_id", player.roomId);

    if (membersError) {
        console.log(membersError.message);
        return;
    }

    const isHost = room.host_id === player.id;

    const allReady =
        members.length >= 2 &&
        members.every(member => member.is_ready === true);

    startGameButton.disabled = !isHost || !allReady;

    if (!isHost) {
        waitingMessage.textContent =
            "Waiting for host to start...";
    } else if (!allReady) {
        waitingMessage.textContent =
            "Waiting for everyone to be ready...";
    } else {
        waitingMessage.textContent =
            "Everyone is ready!";
    }
}


/* =================================
   START GAME
================================= */

async function startGame() {

    if (!player.roomId || !player.id) {
        return;
    }

    startGameButton.disabled = true;
    startGameButton.textContent = "STARTING...";

    const { data, error } = await supabaseClient
        .rpc("start_game", {
            _room_id: player.roomId
        });

    if (error) {

        console.log("Start Game Failed:", error.message);

        startGameButton.disabled = false;
        startGameButton.textContent = "START GAME";

        return;
    }

    gameId = data;

    console.log("Game Started Successfully");
    console.log("Game ID:", gameId);

    startGameButton.style.display = "none";

    waitingMessage.textContent = "Game started!";
}


/* =================================
   REALTIME
================================= */

function subscribeToRoom() {
    if (roomChannel) {
        supabaseClient.removeChannel(roomChannel);
        roomChannel = null;
    }

    onlinePlayerIds.clear();

    roomChannel = supabaseClient
        .channel("room-" + player.roomId, {
            config: {
                broadcast: {
                    self: false
                },
                presence: {
                    key: player.id
                }
            }
        })

        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "room_players",
                filter: "room_id=eq." + player.roomId
            },
            () => {
                loadPlayers();
            }
        )

        .on(
            "presence",
            {
                event: "sync"
            },
            () => {
                const presence =
                    roomChannel.presenceState();

                onlinePlayerIds =
                    new Set(Object.keys(presence));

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

        .subscribe(async (status) => {
            console.log("Realtime Status:", status);

            if (status === "SUBSCRIBED") {
                await roomChannel.track({
                    playerId: player.id
                });
            }
        });
}


/* =================================
   LEAVE ROOM
================================= */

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
    player.avatarType = "cat";
    player.color = "#4779ED";

    playerList.innerHTML = "";

    roomLobby.style.display = "none";
    homeContainer.style.display = "flex";

    nameBox.value = "";
    roomCodeBox.value = "";

    selectColor("#4779ED");

    homeMessage.textContent =
        "ใส่ชื่อ เลือกสี แล้วเริ่มเล่นกับเพื่อนกันเลย";
}


async function setReady() {
    if (!player.roomId || !player.id) {
        return;
    }

    readyButton.disabled = true;

    const newStatus = !player.isReady;

    const { error } = await supabaseClient
        .rpc("set_player_ready", {
            _room_id: player.roomId,
            _is_ready: newStatus
        });

    if (error) {
        console.log("Set Ready Failed:", error.message);
        readyButton.disabled = false;
        return;
    }

    player.isReady = newStatus;

    readyButton.textContent =
        newStatus ? "NOT READY" : "READY";

    readyButton.classList.toggle(
        "is-ready",
        newStatus
    );

    readyButton.disabled = false;

    await loadPlayers();
}

async function handleJoinRoom() {
    const roomCode =
        roomCodeBox.value.trim().toUpperCase();

    if (roomCode === "") {
        console.log("Please enter Room Code");
        return;
    }

    await joinRoom(roomCode);
}

/* =================================
   EMOJI SYSTEM
================================= */

const emojiTimers = new Map();

emojiButton.addEventListener("click", () => {

    const isHidden =
        getComputedStyle(emojiPanel).display === "none";

    emojiPanel.style.display = isHidden ? "grid" : "none";

});

document.querySelectorAll(".emoji-option").forEach((button) => {

    button.addEventListener("click", async () => {

        const emoji = button.textContent;

        if (!roomChannel) {
            return;
        }

        showPlayerEmoji(player.id, emoji);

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


function showPlayerEmoji(playerId, emoji) {

    const playerCard = [...playerList.children].find(
        (card) => card.dataset.playerId === playerId
    );

    if (!playerCard) return;

    const emojiDisplay =
        playerCard.querySelector(".player-emoji");

    if (!emojiDisplay) return;

    clearTimeout(emojiTimers.get(playerId));

    emojiDisplay.textContent = emoji;

    emojiDisplay.classList.remove("emoji-animation");

    void emojiDisplay.offsetWidth;

    emojiDisplay.classList.add("emoji-animation");

    const timer = setTimeout(() => {

        emojiDisplay.textContent = "";

        emojiDisplay.classList.remove("emoji-animation");

        emojiTimers.delete(playerId);

    }, 2000);

    emojiTimers.set(playerId, timer);
}


/* =================================
   BUTTON EVENTS
================================= */

createRoomButton.addEventListener("click", createRoom);

enterRoomButton.addEventListener("click", joinRoom);

leaveRoomButton.addEventListener("click", leaveRoom);

startGameButton.addEventListener("click", startGame);


/* =================================
   ENTER KEY
================================= */

// ปุ่มต่าง ๆ
enterRoomButton.addEventListener(
    "click",
    handleJoinRoom
);

confirmNameButton.addEventListener(
    "click",
    setPlayerName
);

leaveRoomButton.addEventListener(
    "click",
    leaveRoom
);

readyButton.addEventListener(
    "click",
    setReady
);

startGameButton.onclick = startGame;


// กด Enter เพื่อเข้าห้อง
document.addEventListener("keydown", (event) => {
    if (
        event.key === "Enter" &&
        document.activeElement === roomCodeBox
    ) {
        handleJoinRoom();
    }
});


// ตรวจสอบห้องเดิมเมื่อเปิดเว็บ
restoreRoom();


/* =================================
   INITIALIZE
================================= */

restoreRoom();
