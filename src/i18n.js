/* I18N: English/Chinese UI for the companion room pages.
 * Inlined into <head> by scripts/build.mjs from src/i18n.js. Translates page text
 * client-side (exact strings + templated fragments) and leaves anything it
 * doesn\'t know (LLM thoughts, chat, backend logs) untouched.
 * Language: localStorage 'ta-lang' → else browser language. Switching reloads. */
(function () {
  var KEY = 'ta-lang'
  var saved = null
  try { saved = localStorage.getItem(KEY) } catch (e) {}
  var qLang = new URLSearchParams(location.search).get('lang')
  var lang = qLang === 'en' || qLang === 'zh' ? qLang : (saved === 'en' || saved === 'zh' ? saved : (/^zh/i.test(navigator.language || '') ? 'zh' : 'en'))
  window.taI18n = {
    lang: lang,
    set: function (l) { try { localStorage.setItem(KEY, l) } catch (e) {} location.reload() }
  }
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN'
  if (lang !== 'en') { mountSelector(); return }

  // ---------- exact strings (whole trimmed text node / attribute) ----------
  var D = {
    // setup page
    '小屋设置': 'Room settings',
    '选一个已有的 DSH 工作区，让那里的角色使用这间小屋。': 'Pick an existing DSH workspace so its character can live in this room.',
    'DSH 工作区': 'DSH workspace',
    '小屋里显示的称呼': 'Display name in the room',
    '睡觉时间': 'Bedtime',
    '起床时间': 'Wake-up time',
    '风格': 'Style',
    '暖色小屋': 'Cozy cottage',
    '赛博夜城': 'Cyber night city',
    '启用小猫': 'Enable the cat',
    '小猫的名字': "Cat\'s name",
    '小猫': 'Kitty',
    '使用该工作区已绑定的 QQ 私聊': "Use this workspace\'s linked QQ private chat",
    '用 DSH 的模型生成小屋心声': "Generate room thoughts with DSH\'s model",
    '保存并进入小屋': 'Save and enter the room',
    '先看看小屋': 'Preview the room first',
    '选择工作区': 'Choose a workspace',
    '已找到大肥鱼模型。': 'Character model found.',
    '已支持大肥鱼。模型文件可按说明添加。': 'Character model supported. Add the model files as described in the README.',
    '先在 DSH 中打开或创建一个工作区，然后刷新这里。': 'Open or create a workspace in DSH first, then refresh this page.',
    '正在保存……': 'Saving…',
    '保存失败，请再试一次。': 'Save failed, please try again.',
    '无法读取设置。请在运行 DSH 的电脑打开这个页面。': 'Could not read settings. Open this page on the computer running DSH.',
    '请在运行 DSH 的电脑打开小屋设置。': 'Open room settings on the computer running DSH.',
    '请选择有效的设置操作。': 'Please choose a valid settings action.',
    '请从小屋设置提交。': 'Please submit from the room settings page.',
    '设置数据过长。': 'Settings data is too long.',
    '设置数据格式有误。': 'Settings data is malformed.',
    '小屋正在处理上一项任务，请稍后再切换工作区。': 'The room is busy with a previous task. Try switching workspaces again shortly.',

    // room page: static markup
    '小屋': 'Room',
    '正在进屋……': 'Entering the room…',
    '☰ 她在想什么': '☰ What she\'s thinking',
    '指定位置': 'Walk to spot',
    '恢复自动活动': 'Resume routine',
    '去做什么 ▾': 'Activities ▾',
    '🌊 去游泳': '🌊 Go swimming',
    '🎹 弹钢琴': '🎹 Play piano',
    '去游泳': 'Go swimming',
    '弹钢琴': 'Play piano',
    '上岸': 'Get out of the pool',
    '👀 看她': '👀 Watch her',
    '找菲比啾比': 'Find Feibi',
    '让她们聊会儿': 'Let them chat',
    '客厅视角': 'Living room view',
    '🏠 全景': '🏠 Overview',
    '城市地图': 'City map',
    '全图': 'Full map',
    '返回场景': 'Back to scene',
    '进入这里': 'Go inside',
    '派大肥鱼去这里': 'Send her here',
    '看大肥鱼': 'Watch her',
    '拖动平移 · 滚轮缩放 · 右键旋转': 'Drag to pan · Scroll to zoom · Right-drag to rotate',
    '回到地图': 'Back to map',
    '小屋加载中……': 'Loading the room…',
    '刚才在想': 'Just now',
    '让她现在想一下': 'Ask her to think now',
    '在想……': 'Thinking…',
    '身体状态': 'Status',
    '和她说话': 'Talk to her',
    '直接打字，她就在屋里': 'Just type, she\'s right here',
    '跟她说点什么……': 'Say something…',
    '要跟她说的话': 'Message to her',
    '发': 'Send',
    '她在回话……': 'She\'s replying…',
    '她在看……': 'She\'s reading…',
    '没发出去': 'Not sent',
    '她被消息从床上吵醒了': 'Your message woke her up',
    '连不上小屋服务': 'Can\'t reach the room service',
    '街区日常': 'Neighborhood',
    '今天想过的': 'Thoughts today',
    '今天做过的': 'Done today',
    '点「指定位置」后轻点空地，角色会走到标记处。点「恢复自动活动」回到当前作息。左键拖动转视角，右键拖动（手机两指拖动）平移，滚轮或双指缩放。点「看她」或双击她跟随，点「全景」复位。角色模型：':
      'Click \"Walk to spot\", then tap an empty floor area and she\'ll walk there. \"Resume routine\" returns to her schedule. Left-drag to rotate, right-drag (two fingers on mobile) to pan, scroll or pinch to zoom. \"Watch her\" or double-click her to follow; \"Overview\" resets the camera. Character model: ',

    // room page: text set by the 3D bundle
    '大肥鱼模型': 'Character model',
    '模型可在本机按说明配置。': 'The model can be configured on this computer as described in the README.',
    '等大肥鱼在一楼有空时，她们就能聊会儿': 'They can chat once she\'s free on the ground floor',
    '大肥鱼在一楼有空时可以聊会儿': 'They can chat when she\'s free on the ground floor',
    '正在泳池里游泳': 'Swimming in the pool',
    '正在沿台阶下水': 'Walking down the steps into the water',
    '正在走向泳池': 'Heading to the pool',
    '正在回到池边上岸': 'Swimming back to get out',
    '点一处空地作为目的地': 'Tap an empty spot as the destination',
    '暂时走不到泳池台阶': 'Can\'t reach the pool steps right now',
    '这个位置走不到，试试附近空地': 'Can\'t walk there, try a nearby empty spot',
    '泳池露台': 'Pool terrace',
    '房间': 'Room',
    '点地板或地毯上的空地': 'Tap an empty spot on the floor or rug',
    '和菲比啾比聊天': 'Chat with Feibi',
    '刚和菲比啾比聊完': 'Just finished chatting with Feibi',
    '在客厅等菲比啾比': 'Waiting for Feibi in the living room',
    '剧情预演': 'Story preview',
    '可拖动转动视角，点「返回小屋」退出预览': 'Drag to rotate; click \"Back to room\" to exit the preview',
    '返回小屋': 'Back to room',
    '工作室全景': 'Studio overview',
    '医院全景': 'Hospital overview',
    '🏥 病房全景': '🏥 Ward overview',
    '客厅镜头': 'Living room camera',
    '正在走向标记处': 'Walking to the marker',
    '在标记处停留': 'Staying at the marker',
    '正在前往泳池台阶': 'Heading to the pool steps',
    '状态不错': 'Feeling good',
    '梦里': 'Dreaming',
    '还没有': 'Nothing yet',
    '今天还没开始': 'The day hasn\'t started yet',
    '今天的外出安排': 'Today\'s outing',
    '附近有面包店、社区花园和图书室。去过以后，认识的人和做过的事会记在这里。':
      'There\'s a bakery, a community garden and a library nearby. People she meets and things she does there will show up here.',
    '她自己决定的': 'her own choice',
    '在客厅等人来帮忙': 'Waiting in the living room for help',
    '低头缩在沙发上': 'Curled up on the sofa, head down',
    '把视线移开': 'Looks away',
    '抬头开口求助': 'Looks up and asks for help',
    '勉强笑了一下': 'Forces a smile',
    '笑容落了下来': 'The smile fades',
    '开口请人帮忙': 'Asks someone for help',
    '病房预览': 'Ward preview',
    '状态数据缺少当前活动': 'Status data is missing the current activity',
    '小屋状态连接失败': 'Lost connection to room status',
    '暂时连不上小屋，正在重连': 'Can\'t reach the room, reconnecting',
    '菲比啾比加载失败': 'Feibi failed to load',
    '小屋画面同步失败': 'Room view failed to sync',
    '小屋在线，画面更新遇到问题': 'Room is online but the view had trouble updating',
    '小屋暂时无法接收指令，请稍后再试。': 'The room can\'t take commands right now, please try again later.',
    '还没有通路，先停在这里': 'No path yet, stopping here',
    '画质：省电': 'Quality: Power saver',
    '画质：高': 'Quality: High',
    '主人': 'Owner',
    '模型没加载到': 'Model didn\'t load',
    '表情贴图加载失败': 'Expression textures failed to load',
    '模型返回出错': 'Model returned an error',
    '她没回上来': 'She couldn\'t reply',
    '模型响应超时': 'Model response timed out',
    '拿不到 DSH 的模型服务（llm）': 'DSH model service (llm) is unavailable',
    '模型流无效': 'Invalid model stream',
    '模型没给 JSON：': 'Model did not return JSON:',
    '小屋作息已关闭。': 'Room schedule is turned off.',
    '她正在静养，等这一阶段结束再安排。': 'She is resting; wait until this stage ends.',
    '她现在正忙或在外头，等回到屋里再安排。': 'She is busy or out right now; wait until she is back inside.',
    '没有这个动作。': 'Unknown activity.',
    '请从小屋页面下达指令。': 'Please send commands from the room page.',
    '指令格式不对。': 'Invalid command format.',
    '指令太长。': 'Command is too long.',
    '指令格式有误。': 'Malformed command.',
    '请从小屋页面生成心声。': 'Please generate thoughts from the room page.',
    '请从小屋页面聊天。': 'Please chat from the room page.',
    '只接受文字消息。': 'Only text messages are accepted.',
    '消息格式不对。': 'Invalid message format.',
    '一次说得太长了。': 'Message is too long.',
    '消息格式有误。': 'Malformed message.',
    '想说什么？': 'What would you like to say?',
    '一次说三百字以内吧。': 'Please keep messages within 300 characters.',
    '她还在回上一句。': 'She is still replying to your previous message.',
    '黄昏': 'Dusk',
    '晴天': 'Clear',
    '多云': 'Cloudy',
    '下雨': 'Rain',

    // needs & feel chips
    '饱腹': 'Fullness',
    '如厕': 'Bladder',
    '精力': 'Energy',
    '开心': 'Fun',
    '陪伴': 'Social',
    '清爽': 'Hygiene',
    '饿': 'Hungry',
    '想上厕所': 'Needs bathroom',
    '困': 'Sleepy',
    '无聊': 'Bored',
    '想主人': 'Misses you',
    '想洗澡': 'Needs a bath',

    // neighborhood
    '朋友': 'Friend',
    '熟面孔': 'Familiar face',
    '刚认识': 'Just met',
    '阿棠': 'A-Tang',
    '小满': 'Xiaoman',
    '若宁': 'Ruoning',
    '刚出炉的橘皮面包': 'fresh orange-peel bread',
    '怎么把隔夜吐司烤脆': 'crisping up day-old toast',
    '下次想试的小蛋糕': 'small cakes to try next time',
    '哪些花适合种在背风处': 'flowers for sheltered spots',
    '最近几天的日照': 'the sunshine lately',
    '空花盆可以种些什么': 'what to plant in an empty pot',
    '靠窗的空座': 'empty seats by the window',
    '最近归还的新书': 'newly returned books',
    '怎么用废纸做书签': 'making bookmarks from scrap paper',
    '金盏菊刚播种': 'Marigold just planted',
    '金盏菊发芽了': 'Marigold sprouted',
    '金盏菊长出花苞': 'Marigold budding',
    '金盏菊开花了': 'Marigold blooming',
    '🌼 金盏菊刚播种': '🌼 Marigold just planted',
    '🌼 金盏菊发芽了': '🌼 Marigold sprouted',
    '🌼 金盏菊长出花苞': '🌼 Marigold budding',
    '🌼 金盏菊开花了': '🌼 Marigold blooming',
    '《海边小站》': 'Seaside Station',
    '《雨天的窗》': 'Rainy Window',
    '《街角的花盆》': 'Corner Flowerpots',

    // city map
    '街区地图': 'Neighborhood Map',
    '安静的郊区街区，有小屋、小店和公园。': 'A quiet suburban district with homes, shops and a park.',
    '面包店': 'Bakery',
    '阿棠守着柜台，大肥鱼会来挑面包、聊两句。': 'A-Tang runs the counter; she drops by to pick bread and chat.',
    '社区花园': 'Community garden',
    '小满常来照料花圃，大肥鱼的金盏菊也种在这里。': 'Xiaoman tends the flower beds here, and her marigolds grow here too.',
    '图书室': 'Library',
    '若宁在这里。窗边可以看书，也能把书借回家。': 'Ruoning works here. Read by the window or borrow books to take home.',
    '工作室': 'Studio',
    '大肥鱼来这里面试，入职后也会在这儿上班。': 'She interviews here, and works here once hired.',
    '公园步道': 'Park trail',
    '沿河散散步，走累了就在长椅坐一会儿。': 'A stroll along the river, with benches for a rest.',
    '街边小店': 'Corner shop',
    '有文具、贴纸和各式各样的小东西。': 'Stationery, stickers and all sorts of little things.',
    '街角咖啡馆': 'Corner café',
    '咖啡馆': 'Café',
    '找个窗边位置，喝点东西、看几页书。': 'Grab a window seat, have a drink, read a few pages.',
    '小电影院': 'Little cinema',
    '适合休息日挑一场电影慢慢看。': 'Perfect for a slow movie on a day off.',
    '健身房': 'Gym',
    '可以做轻量拉伸，也可以在跑步机上走一会儿。': 'Some light stretching or a walk on the treadmill.',
    '医院': 'Hospital',
    '大肥鱼住院休养时，可以从这里找到她。': 'When she\'s in hospital recovering, you can find her here.',
    '下班回家': 'Heading home from work',
    '正在安排……': 'Arranging…',
    '暂时连不上小屋，请稍后再试。': 'Can\'t reach the room right now, please try again later.',
    '已经安排，等她准备好就会出发。': 'Arranged. She\'ll head out once she\'s ready.',
    '回小屋的路上': 'On the way back home',

    // BGM patch
    '维瓦尔第《冬》': 'Vivaldi – Winter',
    '贝多芬《月光》第一乐章': 'Beethoven – Moonlight Sonata, 1st mvt.',

    // rooms
    '客厅': 'Living room', '餐厅': 'Dining room', '卧室': 'Bedroom', '浴室': 'Bathroom',
    '厨房': 'Kitchen', '阁楼': 'Loft', '二楼': 'Upstairs', '露台': 'Terrace', '病房': 'Ward',

    // fixed activity labels (backend set; exact matches only)
    '在窗边探头张望': 'Peeking out the window', '在地毯上蹦着玩': 'Bouncing on the rug',
    '在餐桌旁吃点心': 'Having a snack at the table', '在客厅翻书': 'Flipping through a book in the living room',
    '在卧室安静休息': 'Resting quietly in the bedroom', '在落地窗边照看绿植': 'Tending plants by the window',
    '去找大肥鱼聊会儿': 'Going to chat with her', '在床上睡觉': 'Sleeping in bed', '睡午觉': 'Taking a nap',
    '被主人的消息吵醒，迷迷糊糊看手机': 'Woken by your message, groggily checking her phone',
    '困了，在客厅坐一会儿': 'Sleepy, sitting in the living room for a bit', '在病房留观': 'Under observation in the ward',
    '出院回家，在沙发上养伤': 'Home from hospital, recovering on the sofa', '在灶台前做饭': 'Cooking at the stove',
    '坐在餐桌前吃饭': 'Eating at the table', '翻冰箱找零食吃': 'Raiding the fridge for snacks', '上厕所': 'In the bathroom',
    '泡澡': 'Taking a bath', '在洗手台洗漱': 'Washing up at the sink', '在电脑前刷视频': 'Watching videos at the computer',
    '趴在窗边发呆': 'Daydreaming by the window', '窝在沙发上看书': 'Reading curled up on the sofa',
    '戴着耳机听歌': 'Listening to music on headphones', '收拾屋子': 'Tidying up', '在衣柜前挑衣服': 'Picking clothes at the wardrobe',
    '给绿萝浇水': 'Watering the pothos', '在屋里晃悠': 'Wandering around the house',
    '在客厅和菲比啾比聊天': 'Chatting with Feibi in the living room', '在指定位置停留': 'Staying at the chosen spot',
    '在露天泳池游泳': 'Swimming in the outdoor pool', '在二楼用望远镜看月亮': 'Watching the moon through the telescope upstairs',
    '窝在二楼的懒人沙发上发呆': 'Lounging on the beanbag upstairs', '在电脑前玩《白色相簿2》': 'Playing White Album 2 on the computer',
    '在电脑前玩 MC': 'Playing Minecraft on the computer', '坐在钢琴凳上弹一小段': 'Playing a short piece at the piano',
    '午休时间，在休息区清醒地坐一会儿': 'Lunch break, sitting in the rest area', '出门前眯一小会儿': 'A quick nap before heading out',
    '原地小憩沉眠': 'Dozing off where she is',
    '在猫窝里团成一团睡觉': 'Curled up asleep in the cat bed', '团在床尾睡觉': 'Sleeping curled at the foot of the bed',
    '摊在太阳晒到的地板上打盹': 'Napping in a sunny spot on the floor', '窝在沙发上眯着眼': 'Squinting on the sofa',
    '蹲在窗边看外面': 'Watching outside from the window', '坐在地毯上舔毛': 'Grooming on the rug',
    '跟在本鱼脚边转来转去': 'Circling around her feet', '埋头吃猫粮': 'Eating cat food',
    '蹲在空碗旁边冲本鱼喵喵叫': 'Meowing at her by the empty bowl', '在猫砂盆里刨坑': 'Digging in the litter box',
    '追着逗猫棒扑来扑去': 'Pouncing after the wand toy', '被本鱼撸得呼噜呼噜': 'Purring while being petted',
    '突然在屋里跑酷': 'Suddenly doing parkour around the house'
  }

  // ---------- templated fragments ----------
  // 'w' = must match the whole text node (captures may be free text).
  // otherwise matched anywhere; edge captures are limited to one token.
  var T = [
    ['手机（同一个 Wi-Fi）打开：{0} · ', 'Open on phone (same Wi-Fi): {0} · '],
    ['作息：{0} 睡 · {1} 起', 'Schedule: sleeps {0} · wakes {1}'],
    [' · 今天想了 {0} 次', ' · thought {0}× today'],
    [' · 主动找主人 {0}/{1}', ' · reached out {0}/{1}'],
    [' · 下次想事约 {0} 分钟后', ' · next thought in ~{0} min'],
    [' 或 ', ' or '],
    ['小屋剧情 · {0} · 预计 {1} 结束当前阶段', 'Room story · {0} · this stage ends around {1}', 'w'],
    ['小屋剧情 · {0}', 'Room story · {0}', 'w'],
    [' · {0} 开始，{1} 分钟了', ' · since {0}, {1} min'],
    [' · 大概 {0} 醒', ' · wakes around {0}'],
    [' · 已经 {0} 分钟', ' · {0} min so far'],
    ['正在走向{0}的标记处', 'Walking to the marker in {0}', 'w'],
    ['已到达{0}的标记处', 'Arrived at the marker in {0}', 'w'],
    ['惦记着：{0}', 'On her mind: {0}', 'w'],
    ['想去：{0}', 'Wants to go: {0}', 'w'],
    ['想跟主人说：{0}', 'Wants to tell you: {0}', 'w'],
    ['{0} · 见过 {1} 次 · 上次聊{2}', '{0} · met {1}× · last talked about {2}', 'w'],
    ['正在参观 · {0}', 'Visiting · {0}', 'w'],
    ['今天打算 · {0}', 'Plans today · {0}', 'w'],
    ['{0} · 大肥鱼模型', '{0} · character model', 'w'],
    ['{0} · 模型待配置', '{0} · model not configured', 'w'],
    ['{0}在跟大肥鱼聊天', '{0} is chatting with her', 'w'],
    ['{0}正往大肥鱼那边走', '{0} is walking over to her', 'w'],
    ['正在读取{0}的位置…', 'Locating {0}…', 'w'],
    ['{0}住在这里。', '{0} live(s) here.', 'w'],
    ['让{0}回小屋', 'Send {0} home', 'b'],
    ['派{0}去这里', 'Send {0} here', 'b'],
    ['去{0}的路上', 'On the way to {0}', 'w'],
    ['状态接口返回 {0}', 'Status endpoint returned {0}', 'w'],
    ['WebGL 开不起来：{0}', 'WebGL failed to start: {0}', 'w'],
    ['角色模型加载失败：{0}', 'Character model failed to load: {0}', 'w'],
    ['加载失败：{0}', 'Failed to load: {0}', 'w'],
    ['想事情出错：模型返回出错（{0}）', 'Thinking failed: Model error ({0})', 'w'],
    ['想事情出错：模型只输出思考未给正文（{0}）', 'Thinking failed: Model reasoning only ({0})', 'w'],
    ['想事情出错：模型没给 JSON：{0}', 'Thinking failed: Model did not return JSON: {0}', 'w'],
    ['想事情出错：{0}', 'Thinking failed: {0}', 'w'],
    ['模型没给 JSON：{0}', 'Model did not return JSON: {0}', 'w'],
    ['模型返回出错（{0}）', 'Model error ({0})', 'w'],
    ['模型只输出思考未给正文（{0}）', 'Model reasoning only ({0})', 'w'],
    ['她没能回上来：{0}', 'She couldn\'t reply: {0}', 'w'],
    ['给{0}添猫粮、换水', 'Refilling {0}\'s food and water', 'w'],
    ['把{0}抱到沙发上撸', 'Cuddling {0} on the sofa', 'w'],
    ['拿逗猫棒逗{0}', 'Playing with {0} using the wand toy', 'w'],
    ['给{0}铲猫砂', 'Scooping {0}\'s litter box', 'w'],
    ['看{0}', 'Watch {0}', 'b'],
    ['{0}的小屋', '{0}\'s room', 'w'],
    [' · 音量 {0}', ' · volume {0}'],
    ['BGM 关', 'BGM off'],
    ['照料过 {0} 盆金盏菊', 'Tended {0} pot(s) of marigolds'],
    ['读完了 {0} 本借来的书', 'Finished {0} borrowed book(s)'],
    ['{0} {1}/{2} 页', '{0} p. {1}/{2}']
  ].map(function (p) {
    var whole = p[2] === 'w' || p[2] === 'b'
    var src = p[0].replace(/[.*+?^$()|[\]\\]/g, '\\$&')
    if (whole) src = '^' + src.replace(/\{\d\}/g, '(.+?)').replace(/\(\.\+\?\)$/, '(.+)') + '$'
    else src = src.replace(/^\{\d\}/, '([^\\s·]+)').replace(/\{\d\}$/, '([^\\s·]+)').replace(/\{\d\}/g, '(.+?)')
    return { re: new RegExp(src, whole ? '' : 'g'), out: p[1], btn: p[2] === 'b' }
  })

  var HAN = /[㐀-鿿]/
  var NOSUB = { '小猫': 1 } // user-chosen names stay as typed
  function sub(v) { var k = v && v.trim(); return k && !NOSUB[k] && D[k] ? D[k] : v }
  function tr(s, exactOnly, inButton) {
    if (!s || !HAN.test(s)) return null
    var k = s.trim()
    if (D[k] != null) return s.replace(k, function () { return D[k] })
    if (exactOnly) return null
    var r = s
    for (var i = 0; i < T.length; i++) {
      if (!HAN.test(r)) break
      var p = T[i]; if (p.btn && !inButton) continue; p.re.lastIndex = 0
      if (!p.re.test(r)) continue
      p.re.lastIndex = 0
      r = r.replace(p.re, function () {
        var g = arguments
        return p.out.replace(/\{(\d)\}/g, function (_, n) { return sub(g[+n + 1]) })
      })
    }
    if (r.indexOf(' · ') >= 0) r = r.split(' · ').map(sub).join(' · ')
    return r !== s ? r : null
  }
  // Free text (LLM thoughts, chat, speech bubble, activity log) only gets
  // exact-string matches so fragment rules never rewrite her own words.
  function freeText(p) {
    return p.closest && !!p.closest('.thought,#chatLog,#bubble,#feibiBubble') ||
      (p.nodeName === 'LI' && p.parentNode && (p.parentNode.id === 'thoughts' || p.parentNode.id === 'log'))
  }

  window.taI18n.tr = tr

  // Keep the bundle\'s "if (el.textContent !== msg) el.textContent = msg" guards
  // working: report the original Chinese for elements we translated, so they
  // don\'t rewrite (and we don\'t re-translate) every frame.
  var orig = new WeakMap()
  var desc = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent')
  Object.defineProperty(Node.prototype, 'textContent', {
    configurable: true, enumerable: desc.enumerable, set: desc.set,
    get: function () { var v = desc.get.call(this); var o = orig.get(this); return o && o[1] === v ? o[0] : v }
  })

  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1 }
  var ATTRS = ['placeholder', 'aria-label', 'title']
  function doText(n) {
    var p = n.parentNode
    if (!p || SKIP[p.nodeName] || (p.isContentEditable)) return
    var before = n.data, t = tr(before, p.nodeType === 1 && freeText(p), p.nodeName === 'BUTTON')
    if (t == null) return
    n.data = t
    if (p.nodeType === 1 && p.childNodes.length === 1) orig.set(p, [before, t])
  }
  function doAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var v = el.getAttribute(ATTRS[i]); if (!v) continue
      var t = tr(v); if (t != null) el.setAttribute(ATTRS[i], t)
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root)
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return
    doAttrs(root)
    var w = document.createTreeWalker(root, 5 /* ELEMENT|TEXT */, null), n
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) doText(n)
      else if (SKIP[n.nodeName]) { /* children are text in script/style; doText skips them */ }
      else doAttrs(n)
    }
  }

  var mo = new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i]
      if (m.type === 'characterData') doText(m.target)
      else if (m.type === 'attributes') doAttrs(m.target)
      else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j])
    }
    mo.takeRecords()
  })
  mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS })

  var css = document.createElement('style')
  css.textContent = '#chatLog:empty::before{content:"No messages yet."!important}'
  document.head.appendChild(css)

  document.addEventListener('DOMContentLoaded', function () { walk(document.documentElement) })
  mountSelector()

  function mountSelector() {
    document.addEventListener('DOMContentLoaded', function () {
      var sel = document.createElement('select')
      sel.id = 'taLang'
      sel.setAttribute('aria-label', 'Language / 语言')
      sel.innerHTML = '<option value="zh">中文</option><option value="en">English</option>'
      sel.value = lang
      sel.addEventListener('change', function () { window.taI18n.set(sel.value) })
      var s = document.createElement('style')
      s.textContent = '#taLang{width:auto;margin:0;font:inherit;font-size:13px;color:inherit;background:rgba(16,18,30,.78);border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:5px 8px;cursor:pointer;pointer-events:auto}' +
        '#taLang.float{position:absolute;top:16px;right:16px}main{position:relative}'
      document.head.appendChild(s)
      var btns = document.getElementById('btns'), main = document.querySelector('main')
      if (btns) btns.appendChild(sel)
      else if (main) { sel.className = 'float'; main.appendChild(sel) }
      else { sel.className = 'float'; sel.style.position = 'fixed'; document.body.appendChild(sel) }
    })
  }
})()
