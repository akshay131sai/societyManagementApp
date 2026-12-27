const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Support 3D model and environment asset extensions
config.resolver.assetExts = Array.from(
  new Set([...config.resolver.assetExts, "glb", "gltf", "mtl", "obj", "hdr", "bin"]),
);

// Deduplicate Three.js so nested deps (e.g. stats-gl -> three@0.170.0) and
// both CJS/ESM entrypoints always resolve to the single root Three.js instance.
const threeRoot = path.resolve(__dirname, "node_modules/three");
const threeEntry = path.resolve(threeRoot, "build/three.module.js");

config.resolver.extraNodeModules = {
  ...(config.resolver.extraNodeModules || {}),
  three: threeRoot,
};

const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "three") {
    return {
      filePath: threeEntry,
      type: "sourceFile",
    };
  }
  if (moduleName.startsWith("three/")) {
    const subPath = moduleName.slice("three/".length);
    return context.resolveRequest(
      { ...context, originModulePath: path.join(threeRoot, "package.json") },
      `./${subPath}`,
      platform,
    );
  }
  if (defaultResolveRequest) {
    return defaultResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
