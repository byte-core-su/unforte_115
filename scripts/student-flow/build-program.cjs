// 用真的滑鼠或觸控，把一整題的積木從工具箱拖到畫布、接好並填完空格。
// create(page, touch) 回傳 { build(id), fillSlots(id) }；build 會回傳和題目目標不同的地方。
module.exports = async function create(page, touch) {
  const cdp = touch ? await page.context().newCDPSession(page) : null;
  const wait = ms => page.waitForTimeout(ms);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  async function drag(from, to) {
    if (!touch) {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 10 });
      await page.mouse.up();
    } else {
      const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      await send('touchStart', from.x, from.y);
      // 手機的工具箱在下方：先往上提，才會拿起積木而不是捲動工具箱。
      const lift = from.fromToolbox ? 48 : 0;
      for (let step = 1; lift && step <= 4; step++) { await send('touchMove', from.x, from.y - lift * step / 4); await wait(9); }
      for (let step = 1; step <= 10; step++) {
        const start = from.y - lift;
        await send('touchMove', from.x + (to.x - from.x) * step / 10, start + (to.y - start) * step / 10);
        await wait(9);
      }
      await send('touchEnd');
    }
    await wait(90);
  }

  // 題目的目標：積木順序、包含關係和每一格的值。
  const goalOf = id => page.evaluate(id => {
    const root = document.getElementById(id);
    const config = id === 'block-program' ? BlockProgramTasks[location.pathname.split('/').at(-1)] : BlockProgramPractice[id];
    const task = BlockStudio.prepare(config.assembly(config).task, config.studio);
    const values = task.cases[+root.querySelector('[data-program-case]').value].values;
    return {
      order: task.goal, parents: task.goalParents,
      defines: task.goal.filter(block => task.blocks[block].define),
      hat: task.goal.find(block => task.blocks[block].view[1] === 'hat' && !task.blocks[block].define) || null,
      branch: task.branch && { id: task.branch.id, solution: task.branch.solution },
      slots: BlockStudio.solution(task, values),
      menus: Object.fromEntries(task.goal.map(block => [block, task.blocks[block].parts.filter(part => part.menu).map(part => part.menu)]))
    };
  }, id);
  const modelOf = id => page.evaluate(id => {
    const { program, parents, slots } = document.getElementById(id).programStudio.model;
    return { program, parents, slots };
  }, id);

  // 工具箱裡的積木；看不到就先捲動工具箱。
  async function pick(id, type) {
    const find = () => page.evaluate(([id, type]) => {
      const flyout = document.getElementById(id).programStudio.workspace.getFlyout().getWorkspace();
      const block = flyout.getBlocksByType(type).find(item => !item.getParent());
      if (!block) return null;
      const shape = block.getSvgRoot().querySelector('.blocklyPath').getBoundingClientRect();
      const box = document.querySelector(`#${id} .blocklyFlyout`).getBoundingClientRect();
      return { x: shape.left + 9, y: shape.top + (block.outputConnection ? shape.height / 2 : Math.min(14, 16 * flyout.scale)), fromToolbox: true,
        before: { x: shape.left < box.left, y: shape.top < box.top + 2 }, after: { x: shape.left + 20 > box.right, y: shape.top + 26 > box.bottom },
        middle: { x: box.left + box.width / 2, y: box.top + box.height / 2 } };
    }, [id, type]);
    const axis = touch ? 'x' : 'y';
    for (let turn = 0; turn < 60; turn++) {
      const spot = await find();
      if (!spot) throw Error(`工具箱沒有 ${type}`);
      if (!spot.before[axis] && !spot.after[axis]) return spot;
      if (touch) await drag(spot.middle, { x: spot.middle.x + (spot.after.x ? -120 : 120), y: spot.middle.y + 2 });
      else {
        await page.mouse.move(spot.middle.x, spot.middle.y);
        await page.mouse.wheel(0, spot.after.y ? 90 : -90);
        await wait(25);
      }
    }
    throw Error(`工具箱捲不到 ${type}`);
  }

  // 把畫布捲到看得見某一塊積木的位置。
  async function reveal(id, type) {
    await page.evaluate(([id, type]) => {
      const workspace = document.getElementById(id).programStudio.workspace, block = workspace.getBlocksByType(type)[0];
      if (!block) throw Error(`畫布上沒有 ${type}`);
      const shape = block.getSvgRoot().querySelector('.blocklyPath').getBoundingClientRect();
      const board = document.querySelector(`#${id} .block-program__board`).getBoundingClientRect();
      const flyout = document.querySelector(`#${id} .blocklyFlyout`).getBoundingClientRect(), narrow = board.width < 640;
      const left = narrow ? board.left : flyout.right, bottom = narrow ? flyout.top : board.bottom;
      if (shape.left < left + 5 || shape.right > board.right - 10 || shape.top < board.top + 5 || shape.bottom > bottom - 60)
        workspace.scroll(workspace.scrollX + left + 25 - shape.left, workspace.scrollY + board.top + 30 - shape.top);
    }, [id, type]);
    await wait(30);
  }

  // 接在某塊積木的下方，或放進它的開口（input）。
  async function attach(id, type, target, input) {
    await reveal(id, target);
    const from = await pick(id, type);
    const to = await page.evaluate(([id, target, input]) => {
      const workspace = document.getElementById(id).programStudio.workspace, block = workspace.getBlocksByType(target)[0];
      const at = () => {
        const connection = input ? block.getInput(input).connection : block.nextConnection;
        return Blockly.utils.svgMath.wsToScreenCoordinates(workspace, new Blockly.utils.Coordinate(connection.x, connection.y));
      };
      const board = document.querySelector(`#${id} .block-program__board`).getBoundingClientRect();
      const flyout = document.querySelector(`#${id} .blocklyFlyout`).getBoundingClientRect(), narrow = board.width < 640;
      const left = narrow ? board.left : flyout.right, bottom = narrow ? flyout.top : board.bottom, point = at();
      if (point.y > bottom - 45 || point.y < board.top || point.x < left)
        workspace.scroll(workspace.scrollX + (point.x < left + 5 ? left + 40 - point.x : 0), workspace.scrollY + board.top + (bottom - board.top) / 2 - point.y);
      const { x, y } = at();
      return { x: x + 12, y: y + 16 };
    }, [id, target, input]);
    await drag(from, to);
  }

  // 空格在畫面上的位置；path 例如 ['COND', 'A']。
  const cell = (id, block, path) => page.evaluate(([id, block, path]) => {
    const workspace = document.getElementById(id).programStudio.workspace;
    let owner = workspace.getBlocksByType(`${id}:${block}`)[0];
    for (const key of path.slice(0, -1)) owner = owner.getInputTargetBlock(key);
    const { connection } = owner.getInput(path.at(-1)), filled = connection.targetBlock();
    if (filled) {
      const box = filled.getSvgRoot().getBoundingClientRect();
      return { x: box.left, y: box.top + box.height / 2, width: box.width };
    }
    const point = Blockly.utils.svgMath.wsToScreenCoordinates(workspace, new Blockly.utils.Coordinate(connection.x, connection.y));
    return { x: point.x, y: point.y + 14 * workspace.scale / .8, width: 20 };
  }, [id, block, path]);

  async function fill(id, block, path, wanted, current) {
    if (same(wanted, current)) return;
    await reveal(id, `${id}:${block}`);
    const right = await page.evaluate(id => document.querySelector(`#${id} .block-program__board`).getBoundingClientRect().right, id);
    let spot = await cell(id, block, path);
    if (spot.x > right - 40) {
      await page.evaluate(([id, distance]) => {
        const { workspace } = document.getElementById(id).programStudio;
        workspace.scroll(workspace.scrollX - distance, workspace.scrollY);
      }, [id, spot.x - right + 140]);
      spot = await cell(id, block, path);
    }
    if (typeof wanted === 'string' && /^-?[\d.]+$/.test(wanted)) {
      const at = [spot.x + spot.width / 2, spot.y];
      await (touch ? page.touchscreen.tap(...at) : page.mouse.click(...at));
      await wait(120);
      await page.keyboard.press('Control+a');
      await page.keyboard.type(wanted);
      await page.keyboard.press('Enter');
      await wait(60);
      return;
    }
    if (typeof wanted === 'string' || current?.op === undefined) {
      const type = typeof wanted === 'string' ? `${id}:value:${wanted}`
        : `studio_${'或且'.includes(wanted.op) ? 'logic' : '＞＜＝≥≤'.includes(wanted.op) ? 'cmp' : 'calc'}`;
      const from = await pick(id, type);
      spot = await cell(id, block, path);
      await drag(from, { x: spot.x + 9, y: spot.y });
      if (typeof wanted === 'string') return;
    }
    await page.evaluate(([id, block, path, operator]) => {
      let target = document.getElementById(id).programStudio.workspace.getBlocksByType(`${id}:${block}`)[0];
      for (const key of path) target = target.getInputTargetBlock(key);
      if (!target) throw Error(`運算積木沒有放進 ${block} ${path}`);
      target.setFieldValue(operator, 'OP');
    }, [id, block, path, wanted.op]);
    await wait(60);
    const now = path.slice(1).reduce((value, key) => value?.[key], (await modelOf(id)).slots[block][path[0]]);
    await fill(id, block, [...path, 'A'], wanted.A, now?.A ?? '');
    await fill(id, block, [...path, 'B'], wanted.B, now?.B ?? '');
  }

  async function fillSlots(id) {
    const goal = await goalOf(id), { slots } = await modelOf(id);
    for (const block of goal.order.filter(item => !goal.defines.includes(item)))
      for (const [slot, wanted] of Object.entries(goal.slots[block]))
        if (!goal.menus[block].includes(slot)) await fill(id, block, [slot], wanted, slots[block][slot]);
  }

  async function build(id) {
    const goal = await goalOf(id), name = block => `${id}:${block}`, last = {};
    for (const block of goal.order) {
      const parent = goal.parents[block] || '';
      if (goal.defines.includes(block)) continue;
      if (block === goal.hat) {
        const from = await pick(id, name(block));
        await drag(from, await page.evaluate(id => {
          const board = document.querySelector(`#${id} .block-program__board`).getBoundingClientRect(), narrow = board.width < 640;
          return { x: board.left + (narrow ? 60 : 420), y: board.top + (narrow ? 22 : 60) };
        }, id));
      } else if (last[parent]) await attach(id, name(block), name(last[parent]));
      else if (!parent) await attach(id, name(block), 'studio_start');
      else await attach(id, name(block), name(parent), goal.defines.includes(parent) ? undefined : 'DO');
      last[parent] = block;
    }
    if (goal.branch) for (const [index, input] of ['THEN', 'ELSE'].entries()) await attach(id, `${id}:outcome:${goal.branch.solution[index]}`, name(goal.branch.id), input);
    await fillSlots(id);
    const model = await modelOf(id), different = [];
    if (!same(model.program, goal.order)) different.push(`順序是 ${model.program}`);
    for (const block of goal.order) {
      if ((model.parents[block] || '') !== (goal.parents[block] || '')) different.push(`${block} 的位置不對`);
      for (const [slot, wanted] of Object.entries(goal.slots[block] || {}))
        if (!same(model.slots[block]?.[slot], wanted)) different.push(`${block} 的空格是 ${JSON.stringify(model.slots[block]?.[slot])}，應為 ${JSON.stringify(wanted)}`);
    }
    return different;
  }
  return { build, fillSlots };
};
