// =========================================
//  ARCLINE · app.js
//  Firebase Auth + Firestore + Storage
// =========================================

import { initializeApp }                          from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword,
         signInWithEmailAndPassword, signOut,
         onAuthStateChanged, sendPasswordResetEmail,
         updatePassword }                         from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, setDoc,
         getDoc, getDocs, addDoc, updateDoc,
         increment, query, orderBy, limit,
         serverTimestamp }                        from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getStorage, ref, uploadBytesResumable,
         getDownloadURL }                         from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

// ── Firebase init ──────────────────────────────────────────
const firebaseConfig = {
  apiKey:            "AIzaSyAsaytLInrGOXm45F-LKAnRVSdJqCqcw7s",
  authDomain:        "flov-music.firebaseapp.com",
  projectId:         "flov-music",
  storageBucket:     "flov-music.firebasestorage.app",
  messagingSenderId: "1097070903631",
  appId:             "1:1097070903631:web:d6befe60e971a269f6853a"
};
const app      = initializeApp(firebaseConfig);
const auth     = getAuth(app);
const db       = getFirestore(app);
const storage  = getStorage(app);

// ── Shared state ───────────────────────────────────────────
let currentUser     = null;   // Firebase user
let currentUserDoc  = null;   // Firestore user doc
let followingArtist = null;   // artist uid being viewed
let toastTimer      = null;

// ── Utility: toast ─────────────────────────────────────────
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function fmt(n) {
  if (n == null) return "0";
  if (n >= 10000) return (n / 10000).toFixed(1) + "만";
  return n.toLocaleString();
}
function fmtTime(s) {
  if (!s) return "0:00";
  return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
}

// ──────────────────────────────────────────────────────────
//  AUTH
// ──────────────────────────────────────────────────────────
export const Auth = {
  switchTab(type, btn) {
    document.querySelectorAll(".auth-tab").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    document.querySelectorAll(".auth-panel").forEach(p => p.classList.remove("active"));
    document.getElementById("af-" + type).classList.add("active");
  },

  toggleArtistField() {
    const v = document.getElementById("j-type").value;
    document.getElementById("j-aname-wrap").classList.toggle("hidden", v !== "artist");
  },

  async login() {
    const email = document.getElementById("l-email").value.trim();
    const pw    = document.getElementById("l-pw").value;
    if (!email || !pw) { toast("이메일과 비밀번호를 입력하세요"); return; }
    try {
      await signInWithEmailAndPassword(auth, email, pw);
      toast("로그인 성공");
      App.nav("home");
    } catch (e) {
      toast("로그인 실패: " + _authError(e.code));
    }
  },

  async join() {
    const email  = document.getElementById("j-email").value.trim();
    const pw     = document.getElementById("j-pw").value;
    const type   = document.getElementById("j-type").value;
    const aname  = document.getElementById("j-aname").value.trim();
    if (!email || !pw)                   { toast("이메일과 비밀번호를 입력하세요"); return; }
    if (pw.length < 8)                   { toast("비밀번호는 8자 이상이어야 합니다"); return; }
    if (type === "artist" && !aname)     { toast("아티스트명을 입력하세요"); return; }
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, pw);
      const uid  = cred.user.uid;
      const userDoc = {
        email,
        type,
        displayName: type === "artist" ? aname : email.split("@")[0],
        createdAt: serverTimestamp(),
        fans: 0,
      };
      if (type === "artist") {
        userDoc.genre = "";
        userDoc.albums = 0;
        userDoc.totalPlays = 0;
      }
      await setDoc(doc(db, "users", uid), userDoc);
      toast("가입 완료! 환영합니다 🎵");
      App.nav("home");
    } catch (e) {
      toast("가입 실패: " + _authError(e.code));
    }
  },

  async logout() {
    await signOut(auth);
    toast("로그아웃 되었습니다");
    App.nav("home");
  },

  async resetPassword() {
    const email = document.getElementById("l-email").value.trim();
    if (!email) { toast("이메일 주소를 먼저 입력하세요"); return; }
    try {
      await sendPasswordResetEmail(auth, email);
      toast("재설정 이메일을 발송했습니다");
    } catch (e) {
      toast("발송 실패: " + _authError(e.code));
    }
  },

  async changePassword() {
    const np = document.getElementById("cpw-new").value;
    const cp = document.getElementById("cpw-confirm").value;
    if (!np || !cp) { toast("새 비밀번호를 입력하세요"); return; }
    if (np.length < 8) { toast("8자 이상이어야 합니다"); return; }
    if (np !== cp)  { toast("비밀번호가 일치하지 않습니다"); return; }
    try {
      await updatePassword(auth.currentUser, np);
      toast("비밀번호가 변경되었습니다");
    } catch (e) {
      toast("변경 실패 (재로그인 후 시도): " + _authError(e.code));
    }
  },
};

function _authError(code) {
  const map = {
    "auth/invalid-email":          "이메일 형식이 올바르지 않습니다",
    "auth/user-not-found":         "존재하지 않는 계정입니다",
    "auth/wrong-password":         "비밀번호가 올바르지 않습니다",
    "auth/email-already-in-use":   "이미 사용 중인 이메일입니다",
    "auth/weak-password":          "비밀번호가 너무 짧습니다",
    "auth/too-many-requests":      "잠시 후 다시 시도하세요",
    "auth/requires-recent-login":  "보안을 위해 재로그인이 필요합니다",
  };
  return map[code] || code;
}

// ──────────────────────────────────────────────────────────
//  UPLOAD
// ──────────────────────────────────────────────────────────
let coverFile = null;
const trackFiles = [];   // [{file, name}]

export const Upload = {
  previewCover(e) {
    const file = e.target.files[0];
    if (!file) return;
    coverFile = file;
    const url = URL.createObjectURL(file);
    const img = document.getElementById("cover-preview");
    img.src = url;
    img.style.display = "block";
    document.getElementById("cover-placeholder").style.display = "none";
  },

  addTracks(e) {
    const files = Array.from(e.target.files);
    files.forEach(f => {
      trackFiles.push({ file: f, name: f.name.replace(/\.mp3$/i, "") });
    });
    this._renderTrackList();
    e.target.value = "";
  },

  _renderTrackList() {
    const list = document.getElementById("up-track-list");
    list.innerHTML = trackFiles.map((t, i) => `
      <div class="trk-up-row">
        <span class="trk-idx">${i + 1}</span>
        <i class="ti ti-music" style="font-size:14px;color:var(--sage)"></i>
        <input type="text" value="${t.name}" onchange="Upload._rename(${i},this.value)" />
        <button class="trk-up-del" onclick="Upload._remove(${i})">×</button>
      </div>`).join("");
  },

  _rename(i, v) { trackFiles[i].name = v; },

  _remove(i) {
    trackFiles.splice(i, 1);
    this._renderTrackList();
  },

  async submit() {
    if (!currentUser) { toast("아티스트 계정으로 로그인하세요"); return; }
    if (currentUserDoc?.type !== "artist") { toast("아티스트 계정만 업로드 가능합니다"); return; }
    const title = document.getElementById("alb-title").value.trim();
    const genre = document.getElementById("alb-genre").value;
    if (!title)           { toast("앨범 제목을 입력하세요"); return; }
    if (!coverFile)       { toast("앨범 커버를 선택하세요"); return; }
    if (!trackFiles.length){ toast("수록곡을 하나 이상 추가하세요"); return; }

    const btn = document.getElementById("up-submit-btn");
    const prog = document.getElementById("up-progress");
    const fill = document.getElementById("up-progress-fill");
    const txt  = document.getElementById("up-progress-txt");
    btn.disabled = true;
    prog.classList.remove("hidden");

    try {
      // 1. 커버 이미지 업로드
      txt.textContent = "커버 이미지 업로드 중...";
      const coverRef = ref(storage, `covers/${currentUser.uid}/${Date.now()}_cover`);
      await _uploadFile(coverRef, coverFile, p => {
        fill.style.width = (p * 40) + "%";
      });
      const coverURL = await getDownloadURL(coverRef);

      // 2. Firestore 앨범 문서 생성
      const albumRef = await addDoc(collection(db, "albums"), {
        title,
        genre,
        artistUid:   currentUser.uid,
        artistName:  currentUserDoc.displayName,
        coverURL,
        trackCount:  trackFiles.length,
        plays:       0,
        createdAt:   serverTimestamp(),
      });

      // 3. 각 MP3 업로드 + 트랙 문서 저장
      for (let i = 0; i < trackFiles.length; i++) {
        const { file, name } = trackFiles[i];
        txt.textContent = `트랙 업로드 중... (${i + 1}/${trackFiles.length})`;
        const tRef = ref(storage, `tracks/${currentUser.uid}/${albumRef.id}/${Date.now()}_${i}`);
        await _uploadFile(tRef, file, p => {
          fill.style.width = (40 + (i / trackFiles.length + p / trackFiles.length) * 55) + "%";
        });
        const audioURL = await getDownloadURL(tRef);
        await addDoc(collection(db, "tracks"), {
          albumId:    albumRef.id,
          albumTitle: title,
          coverURL,
          title:      name,
          artistUid:  currentUser.uid,
          artistName: currentUserDoc.displayName,
          genre,
          audioURL,
          order:      i,
          plays:      0,
          createdAt:  serverTimestamp(),
        });
      }

      // 4. 아티스트 앨범 수 증가
      await updateDoc(doc(db, "users", currentUser.uid), { albums: increment(1) });

      fill.style.width = "100%";
      txt.textContent = "업로드 완료!";
      toast(`"${title}" 앨범이 업로드되었습니다 🎵`);

      setTimeout(() => {
        // reset
        coverFile = null;
        trackFiles.length = 0;
        document.getElementById("alb-title").value = "";
        document.getElementById("cover-preview").style.display = "none";
        document.getElementById("cover-placeholder").style.display = "block";
        document.getElementById("up-track-list").innerHTML = "";
        fill.style.width = "0%";
        prog.classList.add("hidden");
        btn.disabled = false;
        Chart.loadFull();
      }, 1200);

    } catch (e) {
      toast("업로드 실패: " + e.message);
      btn.disabled = false;
      prog.classList.add("hidden");
    }
  },
};

function _uploadFile(storageRef, file, onProgress) {
  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file);
    task.on("state_changed",
      snap => onProgress(snap.bytesTransferred / snap.totalBytes),
      reject,
      resolve
    );
  });
}

// ──────────────────────────────────────────────────────────
//  CHART
// ──────────────────────────────────────────────────────────
let allTracks = [];

export const Chart = {
  async loadHome() {
    const tableEl = document.getElementById("home-chart-table");
    tableEl.innerHTML = `<tr class="loading-row"><td colspan="6">로딩 중...</td></tr>`;
    const q = query(collection(db, "tracks"), orderBy("plays", "desc"), limit(5));
    const snap = await getDocs(q);
    allTracks = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    tableEl.innerHTML = allTracks.map((t, i) => _chartRow(t, i + 1, true)).join("");
  },

  async loadFull() {
    const tableEl = document.getElementById("full-chart-table");
    tableEl.innerHTML = `<tr class="loading-row"><td colspan="6">로딩 중...</td></tr>`;
    const q = query(collection(db, "tracks"), orderBy("plays", "desc"), limit(50));
    const snap = await getDocs(q);
    allTracks = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    tableEl.innerHTML = allTracks.map((t, i) => _chartRow(t, i + 1, false)).join("");
  },

  refreshRows() {
    // re-render visible rows without full reload
    document.getElementById("home-chart-table").innerHTML =
      allTracks.slice(0, 5).map((t, i) => _chartRow(t, i + 1, true)).join("");
    document.getElementById("full-chart-table").innerHTML =
      allTracks.map((t, i) => _chartRow(t, i + 1, false)).join("");
  },
};

function _chartRow(t, rank, short) {
  const isNow = Player.currentTrackId === t.id;
  return `<tr id="cr-${t.id}" class="${isNow ? "now-playing" : ""}" onclick="Player.playTrack('${t.id}')">
    <td><div class="now-bar"></div></td>
    <td><span class="rank-n ${rank <= 3 ? "top" : ""}">${rank}</span></td>
    <td>
      <div class="cover-box">
        ${t.coverURL
          ? `<img src="${t.coverURL}" alt="${t.albumTitle}" loading="lazy" />`
          : `<span class="emoji">🎵</span>`}
      </div>
    </td>
    <td class="td-info">
      <div class="trk-name">${t.title}</div>
      <span class="trk-sub" onclick="event.stopPropagation();App.showChannel('${t.artistUid}')">${t.artistName}</span>
    </td>
    ${short ? "" : `<td class="td-plays">${fmt(t.plays)}</td>`}
    <td class="td-play">
      <button class="play-circ ${isNow && Player.isPlaying ? "active" : ""}"
              onclick="event.stopPropagation();Player.playTrack('${t.id}')"
              aria-label="재생">
        <i class="ti ti-${isNow && Player.isPlaying ? "player-pause" : "player-play"}"></i>
      </button>
    </td>
  </tr>`;
}

// ──────────────────────────────────────────────────────────
//  ALBUMS
// ──────────────────────────────────────────────────────────
export const Albums = {
  async loadRecent() {
    const q = query(collection(db, "albums"), orderBy("createdAt", "desc"), limit(6));
    const snap = await getDocs(q);
    const albums = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const grid = document.getElementById("home-album-grid");
    grid.innerHTML = albums.length
      ? albums.map(a => _albCard(a)).join("")
      : `<span style="font-size:13px;color:var(--ink3)">업로드된 앨범이 없습니다</span>`;
  },

  async loadForArtist(artistUid, gridElId) {
    const q = query(collection(db, "albums"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    const albums = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(a => a.artistUid === artistUid);
    const grid = document.getElementById(gridElId);
    grid.innerHTML = albums.length
      ? albums.map(a => _albCard(a)).join("")
      : `<span style="font-size:13px;color:var(--ink3)">앨범 없음</span>`;
  },
};

function _albCard(a) {
  return `<div class="alb-card" onclick="App.showChannel('${a.artistUid}')">
    <div class="alb-cover">
      ${a.coverURL
        ? `<img src="${a.coverURL}" alt="${a.title}" loading="lazy" />`
        : `<span class="alb-emoji">💿</span>`}
    </div>
    <div class="alb-ttl">${a.title}</div>
    <span class="alb-art" onclick="event.stopPropagation();App.showChannel('${a.artistUid}')">${a.artistName}</span>
  </div>`;
}

// ──────────────────────────────────────────────────────────
//  ARTISTS
// ──────────────────────────────────────────────────────────
export const Artists = {
  async loadAll(elId) {
    const q = query(collection(db, "users"), orderBy("fans", "desc"));
    const snap = await getDocs(q);
    const artists = snap.docs
      .map(d => ({ uid: d.id, ...d.data() }))
      .filter(u => u.type === "artist");
    const el = document.getElementById(elId);
    el.innerHTML = artists.length
      ? artists.map(a => _artRow(a)).join("")
      : `<span style="font-size:13px;color:var(--ink3)">등록된 아티스트가 없습니다</span>`;
  },
};

function _artRow(a) {
  return `<div class="artist-row" onclick="App.showChannel('${a.uid}')">
    <div class="art-ava">
      ${a.photoURL ? `<img src="${a.photoURL}" alt="${a.displayName}" />` : "🎤"}
    </div>
    <div>
      <div class="art-name">${a.displayName}</div>
      <div class="art-genre">${a.genre || ""}</div>
    </div>
    <div class="art-fans">${fmt(a.fans)} 팬</div>
  </div>`;
}

// ──────────────────────────────────────────────────────────
//  PLAYER
// ──────────────────────────────────────────────────────────
const audio = new Audio();
audio.volume = 0.8;

export const Player = {
  currentTrackId: null,
  isPlaying: false,
  queue: [],
  queueIdx: 0,

  async playTrack(trackId) {
    if (this.currentTrackId === trackId) { this.toggle(); return; }

    // find in allTracks cache or fetch
    let track = allTracks.find(t => t.id === trackId);
    if (!track) {
      const snap = await getDoc(doc(db, "tracks", trackId));
      if (!snap.exists()) { toast("트랙을 찾을 수 없습니다"); return; }
      track = { id: snap.id, ...snap.data() };
    }

    this.currentTrackId = trackId;
    this.isPlaying = true;
    audio.src = track.audioURL;
    audio.play().catch(() => toast("재생 실패: 브라우저 정책 또는 파일 오류"));

    // UI
    document.getElementById("p-tname").textContent  = track.title;
    document.getElementById("p-artist").textContent = track.artistName;
    const pCover = document.getElementById("p-cover");
    pCover.innerHTML = track.coverURL
      ? `<img src="${track.coverURL}" alt="" />`
      : `<i class="ti ti-music"></i>`;
    document.getElementById("player").classList.remove("hidden");
    document.getElementById("p-ico").className = "ti ti-player-pause";

    // 재생 수 +1
    updateDoc(doc(db, "tracks", trackId), { plays: increment(1) }).catch(() => {});

    Chart.refreshRows();
  },

  toggle() {
    if (!this.currentTrackId) return;
    if (this.isPlaying) { audio.pause(); this.isPlaying = false; document.getElementById("p-ico").className = "ti ti-player-play"; }
    else                { audio.play();  this.isPlaying = true;  document.getElementById("p-ico").className = "ti ti-player-pause"; }
    Chart.refreshRows();
  },

  prev() {
    const idx = allTracks.findIndex(t => t.id === this.currentTrackId);
    if (idx > 0) this.playTrack(allTracks[idx - 1].id);
  },

  next() {
    const idx = allTracks.findIndex(t => t.id === this.currentTrackId);
    if (idx >= 0 && idx < allTracks.length - 1) this.playTrack(allTracks[idx + 1].id);
  },

  seek(e) {
    const pct = e.offsetX / e.currentTarget.offsetWidth;
    audio.currentTime = pct * (audio.duration || 0);
  },

  setVol(v) { audio.volume = parseFloat(v); },
};

audio.addEventListener("timeupdate", () => {
  if (!audio.duration) return;
  const pct = (audio.currentTime / audio.duration) * 100;
  document.getElementById("p-fill").style.width = pct + "%";
  document.getElementById("p-cur").textContent  = fmtTime(audio.currentTime);
  document.getElementById("p-dur").textContent  = fmtTime(audio.duration);
});

audio.addEventListener("ended", () => { Player.next(); });

// ──────────────────────────────────────────────────────────
//  APP (navigation + channel)
// ──────────────────────────────────────────────────────────
export const App = {
  nav(pageId, btnOrJoinTab) {
    document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
    document.querySelectorAll(".nav-tab").forEach(b => b.classList.remove("active"));

    const page = document.getElementById("pg-" + pageId);
    if (page) page.classList.add("active");

    const tab = document.querySelector(`[data-page="${pageId}"]`);
    if (tab) tab.classList.add("active");

    // auth 탭 전환
    if (pageId === "auth" && btnOrJoinTab === "join") {
      document.querySelectorAll(".auth-tab")[1].click();
    }

    // 페이지별 데이터 로드
    if (pageId === "home")    { Chart.loadHome(); Albums.loadRecent(); Artists.loadAll("home-artist-list"); }
    if (pageId === "chart")   { Chart.loadFull(); }
    if (pageId === "artists") { Artists.loadAll("all-artist-list"); }
  },

  async showChannel(artistUid) {
    followingArtist = artistUid;

    // 아티스트 문서 로드
    const snap = await getDoc(doc(db, "users", artistUid));
    if (!snap.exists()) { toast("아티스트 정보를 찾을 수 없습니다"); return; }
    const a = snap.data();

    document.getElementById("ch-ava").innerHTML   = `<i class="ti ti-music" style="font-size:32px;color:var(--sage)"></i>`;
    document.getElementById("ch-name").textContent  = a.displayName || "아티스트";
    document.getElementById("ch-genre").textContent = a.genre || "";
    document.getElementById("ch-alb-cnt").textContent = fmt(a.albums || 0);
    document.getElementById("ch-plays").textContent   = fmt(a.totalPlays || 0);
    document.getElementById("ch-fans").textContent    = fmt(a.fans || 0);

    const fb = document.getElementById("follow-btn");
    fb.textContent = "팔로우";
    fb.classList.remove("following");

    // 앨범 + 인기 트랙
    await Albums.loadForArtist(artistUid, "ch-album-grid");
    await this._loadChannelTracks(artistUid);

    this.nav("channel");
  },

  async _loadChannelTracks(artistUid) {
    const q = query(collection(db, "tracks"), orderBy("plays", "desc"));
    const snap = await getDocs(q);
    const tracks = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(t => t.artistUid === artistUid)
      .slice(0, 10);
    document.getElementById("ch-track-table").innerHTML =
      tracks.length
        ? tracks.map((t, i) => _chartRow(t, i + 1, false)).join("")
        : `<tr><td colspan="6" style="padding:20px;color:var(--ink3);font-size:13px">트랙 없음</td></tr>`;
  },

  async toggleFollow() {
    if (!currentUser) { this.nav("auth"); return; }
    if (!followingArtist) return;
    const btn = document.getElementById("follow-btn");
    const isFollowing = btn.classList.contains("following");
    const delta = isFollowing ? -1 : 1;
    btn.classList.toggle("following");
    btn.textContent = isFollowing ? "팔로우" : "팔로잉";
    await updateDoc(doc(db, "users", followingArtist), { fans: increment(delta) });
    const cur = parseInt(document.getElementById("ch-fans").textContent.replace(/[^\d]/g, "")) || 0;
    document.getElementById("ch-fans").textContent = fmt(Math.max(0, cur + delta));
    toast(isFollowing ? "팔로우를 취소했습니다" : "팔로우했습니다");
  },
};

// ──────────────────────────────────────────────────────────
//  AUTH STATE LISTENER
// ──────────────────────────────────────────────────────────
onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  const guest  = document.getElementById("nav-guest");
  const member = document.getElementById("nav-member");
  const chip   = document.getElementById("u-chip");
  const upTab  = document.querySelector(".upload-tab");

  if (user) {
    // load user doc
    const snap = await getDoc(doc(db, "users", user.uid));
    currentUserDoc = snap.exists() ? snap.data() : null;

    guest.classList.add("hidden");
    member.classList.remove("hidden");
    chip.textContent = currentUserDoc?.displayName || user.email.split("@")[0];

    if (currentUserDoc?.type === "artist") {
      upTab.classList.remove("hidden");
    }
  } else {
    currentUserDoc = null;
    guest.classList.remove("hidden");
    member.classList.add("hidden");
    upTab.classList.add("hidden");
  }
});

// ──────────────────────────────────────────────────────────
//  GLOBAL EXPORTS (onclick 인라인 핸들러용)
// ──────────────────────────────────────────────────────────
window.App    = App;
window.Auth   = Auth;
window.Upload = Upload;
window.Player = Player;
window.Chart  = Chart;

// ──────────────────────────────────────────────────────────
//  INIT
// ──────────────────────────────────────────────────────────
App.nav("home");
