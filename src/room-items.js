import * as THREE from 'three';

const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: .82 });
const mesh = (parent, geometry, surface, x = 0, y = 0, z = 0) => {
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
};
const box = (group, surface, w, h, d, x, y, z) => mesh(group, new THREE.BoxGeometry(w, h, d), surface, x, y, z);

function paperNote(group) {
  const cream = material(0xffedb8), ink = material(0x75645b), tape = material(0xd68a62);
  box(group, cream, .24, .167, .004, 0, 0, 0);
  for (const [index, width] of [.14, .16, .085].entries()) {
    box(group, ink, width, .006, .001, -.082 + width / 2, .036 - index * .028, .0024);
  }
  box(group, tape, .074, .032, .005, .023, .080, .0033).rotation.z = .12;
  group.rotation.y = Math.PI / 2;
  group.rotation.z = -.08;
}

function bookmark(group) {
  const surface = material(0xd88780);
  box(group, surface, .062, .002, .153, 0, 0, 0);
  box(group, material(0xf9ddae), .045, .0008, .010, 0, .0013, .056);
  return surface;
}

function coveredSupper(group) {
  const ceramic = material(0x78a69f);
  mesh(group, new THREE.LatheGeometry([[0, 0], [.076, 0], [.108, .025], [.128, .064], [.125, .069], [0, .069]]
    .map(([x, y]) => new THREE.Vector2(x, y)), 20), ceramic);
  mesh(group, new THREE.CylinderGeometry(.119, .132, .020, 20), material(0xc0ded1), 0, .081);
  mesh(group, new THREE.SphereGeometry(.022, 10, 6), ceramic, 0, .102).scale.set(1.15, .58, 1.15);
}

function potOfCalendula(group) {
  mesh(group, new THREE.CylinderGeometry(.096, .071, .14, 16), material(0xba765e), 0, .071);
  mesh(group, new THREE.CylinderGeometry(.096, .096, .018, 16), material(0xca8c6e), 0, .139);
  mesh(group, new THREE.CylinderGeometry(.082, .082, .006, 12), material(0x504031), 0, .150);
  const green = material(0x537b50), gold = material(0xfcb037), amber = material(0xf17b22), center = material(0xbe6c31);
  const oval = new THREE.SphereGeometry(1, 8, 5);
  const blooms = [[-.052, .286, .015], [.029, .337, .016], [.064, .258, -.012]];
  for (const [index, [x, y, z]] of blooms.entries()) {
    const start = new THREE.Vector3(x * .25, .15, z * .25), end = new THREE.Vector3(x, y, z);
    const direction = end.clone().sub(start);
    const stalk = mesh(group, new THREE.CylinderGeometry(.004, .007, direction.length(), 5), green);
    stalk.position.copy(start).lerp(end, .5);
    stalk.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    const leaf = mesh(group, oval, green, x * .64, y * .72, z - .030);
    leaf.scale.set(.021, .006, .053);
    leaf.rotation.x = -.28;
    const flower = new THREE.Group();
    flower.position.set(x, y, z);
    flower.rotation.x = .44 - index * .15;
    group.add(flower);
    for (let petal = 0; petal < 10; petal++) {
      const angle = petal * Math.PI / 5;
      const disk = mesh(flower, oval, index === 2 ? amber : gold, Math.sin(angle) * .031, 0, Math.cos(angle) * .031);
      disk.scale.set(.012, .0048, .022);
      disk.rotation.y = angle;
    }
    mesh(flower, oval, center, 0, .004).scale.set(.020, .010, .020);
  }
}

const locations = {
  note: { at: [6.034, 1.46, 2.08], azimuth: 80, elevation: 7, distance: 1.30 },
  bookmark: { at: [10.94, .355, 2.85], azimuth: 158, elevation: 47, distance: 1.16 },
  calendula: { at: [6.40, .380, 1.93], azimuth: 43, elevation: 19, distance: 1.40 },
  supper: { at: [9.34, .763, 8.21], azimuth: 53, elevation: 32, distance: 1.26 },
};

export function installRoomItems(scene, canvas, camera, { focus, canInspect, reveal }) {
  const section = document.getElementById('roomItems'), list = document.getElementById('roomItemList');
  const details = document.getElementById('roomItemDetails');
  const models = new Map();
  const ray = new THREE.Raycaster(), point = new THREE.Vector2();
  let objects = [], key = '', down;

  function inspect(id, moveCamera) {
    const item = objects.find(entry => entry.id === id);
    if (!item) return;
    const model = models.get(id), { azimuth, elevation, distance } = locations[id];
    if (moveCamera && !item.stored && model && canInspect()) focus(model.position.toArray(), azimuth, elevation, distance);
    details.textContent = item.detail;
    details.hidden = false;
  }
  list.addEventListener('click', (e) => {
    const button = e.target.closest('[data-room-item]');
    if (button) inspect(button.dataset.roomItem, true);
  });
  canvas.addEventListener('pointerdown', (e) => { down = e.button === 0 ? [e.clientX, e.clientY] : null; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5 || !canInspect()) return;
    down = null;
    const r = canvas.getBoundingClientRect();
    point.set(2 * (e.clientX - r.left) / r.width - 1, 1 - 2 * (e.clientY - r.top) / r.height);
    ray.setFromCamera(point, camera);
    const hit = ray.intersectObjects([...models.values()].filter(group => group.visible), true)[0];
    if (!hit) return;
    for (const [id, group] of models) if (hit.object.parent === group || hit.object.parent?.parent === group) {
      reveal();
      inspect(id, false);
      break;
    }
  });
  canvas.addEventListener('pointercancel', () => { down = null; });

  return {
    sync(items = []) {
      objects = items.filter(item => Object.hasOwn(locations, item.id));
      const nextKey = JSON.stringify(objects);
      if (nextKey === key) return;
      key = nextKey;
      details.hidden = true;
      for (const group of models.values()) group.visible = false;
      for (const item of objects) {
        if (item.stored) continue;
        let model = models.get(item.id);
        if (!model) {
          model = new THREE.Group();
          model.name = 'room-object:' + item.id;
          if (item.id === 'note') paperNote(model);
          if (item.id === 'bookmark') model.userData.surface = bookmark(model);
          if (item.id === 'calendula') potOfCalendula(model);
          if (item.id === 'supper') coveredSupper(model);
          model.position.set(...locations[item.id].at);
          scene.add(model);
          models.set(item.id, model);
        }
        if (item.id === 'bookmark') {
          model.position.set(...(item.inBook ? [10.823, .365, 2.868] : locations.bookmark.at));
          model.rotation.y = item.inBook ? -.17 : -.44;
          model.userData.surface.color.setHex(item.name === '手裁纸书签' ? 0xaccab5 : 0xd88780);
        }
        model.visible = true;
      }
      list.replaceChildren(...objects.map(item => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.roomItem = item.id;
        button.textContent = item.name;
        return button;
      }));
      section.hidden = !objects.length;
    },
    showAtHome(visible) {
      for (const item of objects) {
        const model = models.get(item.id);
        if (model) model.visible = visible && !item.stored;
      }
    },
  };
}
