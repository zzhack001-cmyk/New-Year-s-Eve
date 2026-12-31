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
let gameChannel = null;

let currentGameData = null;
let isPreparingGame = false;
let loadingAttempts = 0;

let presenceSynced = false;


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

    startRoomHeartbeat();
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

    // ไม่มีห้องที่บันทึกไว้
    if (!savedRoom) {
        console.log("No Saved Room");
        return;
    }

    try {

        const roomData = JSON.parse(savedRoom);

        if (!roomData.roomId || !roomData.roomCode) {
            throw new Error("Invalid Saved Room Data");
        }

        // 1. กู้คืน Guest Session
        const result = await createGuest();

        if (result.error) {
            throw new Error(result.error);
        }

        player.id = result.id;
        player.roomId = roomData.roomId;
        player.roomCode = roomData.roomCode;

        // 2. โหลดข้อมูลผู้เล่นเดิม
        const { data: member, error } = await supabaseClient
            .from("room_players")
            .select(`
                player_name,
                status,
                player_color,
                is_ready
            `)
            .eq("room_id", player.roomId)
            .eq("player_id", player.id)
            .maybeSingle();

        if (error) {
            throw error;
        }

        if (!member) {
            throw new Error("Player is no longer in this room");
        }

        // 3. คืนค่าข้อมูลผู้เล่น
        player.name = member.player_name;
        player.status = member.status;
        player.color = member.player_color || "#4779ED";
        player.isReady = member.is_ready === true;
        player.avatarType = "cat";

        // 4. กลับเข้า Lobby
        nameBox.value = player.name;
        await enterLobby();

        selectColor(player.color);

        console.log("Room Restored Successfully");

        // 5. ตรวจสอบว่ามีเกมที่กำลังเล่นอยู่หรือไม่
        const activeGameId = await getGameId();

        if (activeGameId) {

            gameId = activeGameId;

            console.log("Active Game Found:", gameId);

            // 6. กลับเข้าเกมเดิม
            await showLoadingScreen();

        } else {

            gameId = null;

            console.log("No Active Game");

        }

    } catch (error) {

        console.log(
            "Restore Room Failed:",
            error.message
        );

        // ไม่ลบข้อมูลห้องทิ้งเมื่อเกิด Network Error
        // เพื่อให้ลองกู้คืนได้อีกครั้งในภายหลัง

        homeContainer.style.display = "flex";
        roomLobby.style.display = "none";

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

        // Avatar
        const avatar = document.createElement("div");
        avatar.classList.add("player-avatar");

        const name = member.player_name || "?";
        avatar.textContent = name.trim().charAt(0).toUpperCase();

        avatar.style.backgroundColor =
            member.player_color || "#4779ED";

        // Online Dot
        const onlineDot = document.createElement("div");
        onlineDot.classList.add("player-online-dot");

        if (!onlinePlayerIds.has(member.player_id)) {
            onlineDot.classList.add("offline");
        }

        avatar.appendChild(onlineDot);

        // Player Name
        const playerName = document.createElement("div");
        playerName.classList.add("player-name");
        playerName.textContent =
            member.player_name || "Waiting...";

        // Ready Status
        const readyStatus = document.createElement("div");
        readyStatus.classList.add("player-ready-status");

        if (member.is_ready === true) {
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

    // Empty Slots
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

    // Update Current Player
    const currentPlayer = data.find(
        member => member.player_id === player.id
    );

    if (currentPlayer) {
        player.isReady = currentPlayer.is_ready === true;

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

    try {

        const { data, error } = await supabaseClient
            .rpc("start_game", {
                _room_id: player.roomId
            });

        if (error) {
            throw error;
        }

        gameId = data;

        console.log("Game Started Successfully");
        console.log("Game ID:", gameId);

        await showLoadingScreen();

    } catch (error) {

        console.log("Start Game Failed:", error.message);

        startGameButton.disabled = false;
        startGameButton.textContent = "START GAME";
    }
}


/* =================================
   REALTIME
================================= */


function subscribeToRoom() {

    console.log("ROOM ID:", player.roomId);
    console.log("PLAYER ID:", player.id);

    if (!player.roomId || !player.id) {
        console.log("Realtime Failed: Missing Player Data");
        return;
    }

    if (roomChannel) {
        supabaseClient.removeChannel(roomChannel);
        roomChannel = null;
    }

    onlinePlayerIds.clear();
    presenceSynced = false;

    roomChannel = supabaseClient
        .channel("room-" + player.roomId, {
            config: {
                broadcast: { self: false },
                presence: { key: player.id }
            }
        })

        .on(
            "postgres_changes",
            {
                event: "UPDATE",
                schema: "public",
                table: "rooms",
                filter: "id=eq." + player.roomId
            },
            (payload) => {
                console.log("ROOM UPDATE RECEIVED:", payload.new.status);

                if (payload.new.status === "playing") {
                    console.log("Room Started!");
                    showLoadingScreen();
                }
            }
        )

        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "room_players",
                filter: "room_id=eq." + player.roomId
            },
            () => loadPlayers()
        )

        .on(
            "presence",
            { event: "sync" },
            () => {

                const presence = roomChannel.presenceState();

                onlinePlayerIds =
                    new Set(Object.keys(presence));

                presenceSynced = true;

                loadPlayers();

                if (gameId) {
                    loadLoadingPlayers();
                }
            }
        )

        .on(
            "broadcast",
            { event: "player-emoji" },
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

                console.log("ROOM REALTIME CONNECTED");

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

    if (readyButton.disabled) {
        return;
    }

    readyButton.disabled = true;

    const newStatus = !player.isReady;

    try {
        const { data, error } = await supabaseClient
                .rpc("set_player_ready", {
                    _room_id: player.roomId,
                    _is_ready: newStatus
                });

            console.log("RPC RESULT:", data, error);
            console.log("READY DEBUG:", {
                playerId: player.id,
                roomId: player.roomId,
                newStatus: newStatus,
                error: error
            });

        if (error) {
            console.log("Set Ready Failed:", error.message);
            return;
        }

        player.isReady = newStatus;

        await loadPlayers();

    } catch (error) {
        console.log("Set Ready Failed:", error);

    } finally {
        readyButton.disabled = false;
    }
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


/* OPEN / CLOSE EMOJI PANEL */

emojiButton.addEventListener("click", () => {

    const isHidden =
        getComputedStyle(emojiPanel).display === "none";

    emojiPanel.style.display = isHidden ? "grid" : "none";

});


/* SELECT EMOJI */

document.querySelectorAll(".emoji-option").forEach((button) => {

    button.addEventListener("click", async () => {

        const emoji = button.textContent;

        if (!roomChannel) {
            return;
        }

        // แสดงอีโมจิบนโปรไฟล์ตัวเอง
        showPlayerEmoji(player.id, emoji);

        // ส่งอีโมจิให้ผู้เล่นคนอื่น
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


/* =========================
   EMOJI FLOAT ANIMATION
========================= */

function showPlayerEmoji(playerId, emoji) {

    const playerCard = [...playerList.children].find(
        (card) => card.dataset.playerId === playerId
    );

    if (!playerCard) return;

    const avatar = playerCard.querySelector(".player-avatar");

    if (!avatar) return;


    // ลบอนิเมชั่นเก่า

    const previous = emojiTimers.get(playerId);

    if (previous) {
        clearTimeout(previous.timer);
        previous.element.remove();
        emojiTimers.delete(playerId);
    }


    // หาตำแหน่งโปรไฟล์

    const rect = avatar.getBoundingClientRect();


    // สร้าง Emoji Overlay

    const emojiDisplay = document.createElement("div");

    emojiDisplay.className = "player-emoji-overlay";
    emojiDisplay.textContent = emoji;

    emojiDisplay.style.left =
        `${rect.left + rect.width / 2}px`;

    emojiDisplay.style.top =
        `${rect.top - 8}px`;


    document.body.appendChild(emojiDisplay);


    // ลบหลัง Animation จบ

    const timer = setTimeout(() => {

        emojiDisplay.remove();
        emojiTimers.delete(playerId);

    }, 2000);


    emojiTimers.set(playerId, {
        timer: timer,
        element: emojiDisplay
    });

}


async function getGameId() {

    const { data, error } = await supabaseClient
        .from("games")
        .select("id")
        .eq("room_id", player.roomId)
        .eq("status", "playing")
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (error) {
        throw error;
    }

    if (!data) {
        return null;
    }

    return data.id;
}

async function updateGameLoadingStatus(status) {

    if (!gameId || !player.id) {
        throw new Error("Missing game or player ID");
    }

    const { data, error } = await supabaseClient.rpc(
        "set_game_loading_status",
        {
            _game_id: gameId,
            _status: status
        }
    );

    if (error) {
        throw error;
    }

    return data;
}

function renderGamePlayers() {
    console.log("RENDER GAME PLAYERS RUNNING");

    console.log("PLAYERS DATA:", currentGameData?.players);



    const leftContainer =
        document.getElementById("game-player-left");

    const rightContainer =
        document.getElementById("game-player-right");

    if (!leftContainer || !rightContainer) return;

    leftContainer.innerHTML = "";
    rightContainer.innerHTML = "";

    if (!currentGameData?.players) return;

    const players = currentGameData.players;

    players.forEach((member, index) => {

        const roomData = member.room_players || {};

        const name =
            roomData.player_name ||
            member.player_name ||
            "?";

        const color =
            roomData.player_color ||
            "#4779ED";

        const profile = document.createElement("div");
        profile.className = "game-player-profile";

        if (member.player_id === player.id) {
            profile.classList.add("current-player");
        }

        const avatar = document.createElement("div");
        avatar.className = "game-player-avatar";
        avatar.textContent = name.trim().charAt(0).toUpperCase();
        avatar.style.backgroundColor = color;

        const playerName = document.createElement("div");
        playerName.className = "game-player-name";
        playerName.textContent = name;

        profile.appendChild(avatar);
        profile.appendChild(playerName);

        if (index % 2 === 0) {
            leftContainer.appendChild(profile);
        } else {
            rightContainer.appendChild(profile);
        }

    });
}


async function waitForAllPlayersReady() {

    const loadingText =
        document.getElementById("loading-text");

    while (true) {

        const { data, error } = await supabaseClient
            .from("game_players")
            .select("player_id, loading_status")
            .eq("game_id", gameId);

        if (error) {
            throw error;
        }

        if (!data || data.length < 2) {
            throw new Error("Player data incomplete");
        }

        const readyCount = data.filter(
            p => p.loading_status === "ready"
        ).length;

        const totalPlayers = data.length;

        loadingText.textContent =
            "WAITING FOR PLAYERS (" +
            readyCount +
            "/" +
            totalPlayers +
            ")";

        console.log(
            "Players Ready:",
            readyCount + "/" + totalPlayers
        );

        if (readyCount === totalPlayers) {
            console.log("All Players Ready!");
            return true;
        }

        await new Promise(resolve =>
            setTimeout(resolve, 1000)
        );
    }
}




async function showLoadingScreen() {

    if (isPreparingGame) return;

    isPreparingGame = true;
    loadingAttempts = 0;

    const loadingContainer =
        document.getElementById("loading-container");

    const roomLobby =
        document.getElementById("room-lobby");

    const gameContainer =
        document.getElementById("game-container");

    const loadingText =
        document.getElementById("loading-text");

    roomLobby.style.display = "none";
    gameContainer.style.display = "none";
    loadingContainer.style.display = "flex";

    setLoadingProgress(0);

    try {

        while (true) {

            loadingAttempts++;

            try {

                loadingText.textContent =
                    "PREPARING YOUR GAME";

                // 1. ค้นหา Game ID
                if (!gameId) {
                    gameId = await getGameId();
                }

                if (!gameId) {
                    throw new Error("Game not available yet");
                }

                setLoadingProgress(15);

                // 2. สมัคร Realtime
                subscribeToGameLoading();

                // 3. โหลดข้อมูลเกมและผู้เล่น
                const [
                    gameResult,
                    playersResult
                ] = await Promise.all([

                    supabaseClient
                        .from("games")
                        .select(
                            "id, room_id, status, current_stage, hearts"
                        )
                        .eq("id", gameId)
                        .single(),

                    supabaseClient
                        .from("game_players")
                        .select(`
                            player_id,
                            room_player_id,
                            player_name,
                            status,
                            joined_order,
                            room_players (
                                player_name,
                                player_color
                            )
                        `)
                        .eq("game_id", gameId)
                        .order("joined_order")

                ]);

                if (gameResult.error) {
                    throw gameResult.error;
                }

                if (playersResult.error) {
                    throw playersResult.error;
                }

                if (!gameResult.data) {
                    throw new Error("Game data unavailable");
                }

                if (gameResult.data.status !== "playing") {
                    throw new Error("Game is not ready");
                }

                if (
                    !playersResult.data ||
                    playersResult.data.length < 2
                ) {
                    throw new Error("Player data incomplete");
                }

                // 4. ตรวจสอบ Stage ปัจจุบัน
                const currentStage =
                    Number(gameResult.data.current_stage);

                if (
                    !Number.isInteger(currentStage) ||
                    currentStage < 1
                ) {
                    throw new Error("Invalid game stage");
                }

                setLoadingProgress(45);

                // 5. โหลดการ์ดของผู้เล่น
                const cardsResult = await supabaseClient
                    .from("player_cards")
                    .select(
                        "stage_number, card_type, number_value"
                    )
                    .eq("game_id", gameId)
                    .eq("player_id", player.id)
                    .eq("stage_number", currentStage);

                if (cardsResult.error) {
                    throw cardsResult.error;
                }

                setLoadingProgress(70);

                // 6. เก็บข้อมูลเกม
                currentGameData = {
                    game: gameResult.data,
                    players: playersResult.data,
                    myCards: cardsResult.data || []
                };

                renderGamePlayers();

                // 7. แจ้งว่าตัวเองโหลดเสร็จแล้ว
                loadingText.textContent =
                    "SYNCHRONIZING GAME";

                await updateGameLoadingStatus("ready");

                setLoadingProgress(90);

                // 8. รอผู้เล่นทุกคนพร้อม
                await waitForAllPlayersReady();

                // 9. เปิดเกมเมื่อทุกคนพร้อมแล้ว
                loadingText.textContent =
                    "GAME READY!";

                setLoadingProgress(100);

                await new Promise(resolve =>
                    setTimeout(resolve, 700)
                );

                loadingContainer.style.display = "none";
                gameContainer.style.display = "flex";

                console.log("Entered Game Successfully");
                console.log(
                    "Current Stage:",
                    currentStage
                );
                console.log(
                    "My Cards:",
                    currentGameData.myCards
                );

                return;

            } catch (error) {

                console.log(
                    "Loading Attempt " +
                    loadingAttempts +
                    " Failed:",
                    error.message
                );

                loadingText.textContent =
                    "PREPARING YOUR GAME";

                setLoadingProgress(0);

                await new Promise(resolve =>
                    setTimeout(resolve, 2000)
                );
            }
        }

    } finally {

        isPreparingGame = false;

    }
}



async function loadLoadingPlayers() {

    // หน้า Loading ไม่แสดงรายชื่อผู้เล่นแล้ว
    // เก็บฟังก์ชันไว้เพื่อรองรับการเรียกจากระบบเดิม

    return;
}



function renderLoadingPlayers(players) {

    // หน้า Loading ใหม่ไม่แสดงรายชื่อผู้เล่น
    // จึงไม่ต้องสร้าง Player Cards อีกต่อไป

    return;
}



function subscribeToGameLoading() {

    if (!gameId) return;

    // ถ้าสมัคร Channel ของเกมนี้แล้ว ไม่ต้องสร้างใหม่
    if (
        gameChannel &&
        gameChannel.topic === "realtime:game-loading-" + gameId
    ) {
        return;
    }

    // ลบ Channel เก่าหากเป็นคนละเกม
    if (gameChannel) {
        supabaseClient.removeChannel(gameChannel);
        gameChannel = null;
    }

    gameChannel = supabaseClient
        .channel("game-loading-" + gameId)

        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "game_players",
                filter: "game_id=eq." + gameId
            },
            payload => {

                console.log(
                    "Game Player Updated:",
                    payload
                );

            }
        )

        .subscribe(status => {

            console.log(
                "Game Loading Realtime:",
                status
            );

        });
}



function setLoadingProgress(percent) {

    const progressBar =
        document.getElementById("loading-progress-bar");

    const progressText =
        document.getElementById("loading-percent");

    const value = Math.max(0, Math.min(100, percent));

    progressBar.style.width = value + "%";
    progressText.textContent = value + "%";
}



let heartbeatTimer = null;
let heartbeatInProgress = false;

async function sendRoomHeartbeat() {

    if (!player.id || !player.roomId) return;
    if (heartbeatInProgress) return;

    heartbeatInProgress = true;

    try {

        const { error } = await supabaseClient
            .from("room_players")
            .update({
                last_seen: new Date().toISOString()
            })
            .eq("room_id", player.roomId)
            .eq("player_id", player.id);

        if (error) {
            throw error;
        }

        console.log("Heartbeat Sent");

    } catch (error) {

        console.log(
            "Heartbeat Failed:",
            error.message
        );

    } finally {

        heartbeatInProgress = false;

    }
}

function startRoomHeartbeat() {

    if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }

    // ส่งสัญญาณทันที
    sendRoomHeartbeat();

    // ส่งทุก 30 วินาที
    heartbeatTimer = setInterval(() => {

        if (document.visibilityState === "visible") {
            sendRoomHeartbeat();
        }

    }, 30000);
}

// เมื่อกลับมาเปิดหน้าเว็บ
document.addEventListener(
    "visibilitychange",
    () => {

        if (document.visibilityState === "visible") {
            sendRoomHeartbeat();
        }

    }
);

// เมื่อกลับมาจากการพักหน้าเว็บ
window.addEventListener("pageshow", () => {
    sendRoomHeartbeat();
});



/* =================================
   BUTTON EVENTS
================================= */

createRoomButton.addEventListener("click", createRoom);

enterRoomButton.addEventListener("click", joinRoom);

leaveRoomButton.addEventListener("click", leaveRoom);

readyButton.addEventListener("click", setReady);

startGameButton.addEventListener("click", startGame);

/* =================================
   ENTER KEY
================================= */

document.addEventListener("keydown", (event) => {

    if (
        event.key === "Enter" &&
        document.activeElement === roomCodeBox
    ) {
        joinRoom();
    }

});


/* =================================
   APP INITIALIZATION
================================= */

async function initializeApp() {

    console.log("Initializing New Year's Eve...");

    try {

        await restoreRoom();

    } catch (error) {

        console.error(
            "App Initialization Failed:",
            error.message
        );

    }

}

initializeApp();