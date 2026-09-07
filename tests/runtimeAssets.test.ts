const fs = require('fs');
const path = require('path');
const projectRoot = path.resolve('.');
const projectConfig = require('../project.config.json');
const appConfig = require('../miniprogram/app.json');

const MODELS: Record<string, { packageName: string; packageRoot: string }> = {
  brass: { packageName: 'modelBrass', packageRoot: 'pkg-model-brass' },
  lighter1: { packageName: 'modelLighter1', packageRoot: 'pkg-model-lighter1' },
  lighter2: { packageName: 'modelLighter2', packageRoot: 'pkg-model-lighter2' },
  lighter3: { packageName: 'modelLighter3', packageRoot: 'pkg-model-lighter3' },
  lighter4: { packageName: 'modelLighter4', packageRoot: 'pkg-model-lighter4' },
  engraved: { packageName: 'modelEngraved', packageRoot: 'pkg-model-engraved' },
};

test('动态引用的海报与 GLB 不会被开发者工具按未使用文件裁掉', () => {
  expect(projectConfig.setting.ignoreDevUnusedFiles).toBe(false);

  const privateConfigPath = path.join(projectRoot, 'project.private.config.json');
  if (fs.existsSync(privateConfigPath)) {
    const privateConfig = JSON.parse(fs.readFileSync(privateConfigPath, 'utf8'));
    expect(privateConfig.setting.ignoreDevUnusedFiles).not.toBe(true);
  }

  for (const [id, model] of Object.entries(MODELS)) {
    const posterName = id === 'brass' ? 'lighter-brass.png' : id === 'engraved' ? 'lighter-engraved.png' : `${id}.png`;
    const poster = path.join(projectRoot, 'miniprogram', 'assets', 'ui', posterName);
    const glb = path.join(projectRoot, 'miniprogram', model.packageRoot, 'assets', 'lighter.glb');
    expect(fs.statSync(poster).size).toBeGreaterThan(0);
    expect(fs.statSync(glb).size).toBeGreaterThan(0);
    expect(appConfig.subPackages).toContainEqual(expect.objectContaining({
      name: model.packageName,
      root: model.packageRoot,
    }));
  }
  for (const id of ['baiqiao', 'yehang', 'yuanshan']) {
    expect(fs.statSync(path.join(projectRoot, 'miniprogram', 'assets', 'ui', `pack-${id}.png`)).size).toBeGreaterThan(0);
  }
});
