# Skapar tvos/PlayroomSiege.xcodeproj. Kör från repots rot efter nya källfiler.
import glob, os

def ident(n): return f"5E1E6E{n:018d}"

swift = sorted(os.path.basename(p) for p in glob.glob('tvos/PlayroomSiege/*.swift'))
# (namn, filtyp, byggfas). Art och Sounds kopieras som mappar.
files = [(n, 'sourcecode.swift', 'src') for n in swift] + [
    ('core.js', 'sourcecode.javascript', 'res'), ('Art', 'folder', 'res'), ('Sounds', 'folder', 'res')]

objs, children, phases = [], [], {'src': [], 'res': []}
for i, (name, kind, phase) in enumerate(files):
    ref, build = ident(100 + i), ident(200 + i)
    objs.append(f'{ref} = {{isa = PBXFileReference; lastKnownFileType = {kind}; path = {name}; sourceTree = "<group>"; }};')
    objs.append(f'{build} = {{isa = PBXBuildFile; fileRef = {ref}; }};')
    children.append(ref)
    phases[phase].append(build)

def seq(xs): return '(' + ''.join(f'{x}, ' for x in xs) + ')'

project, target, main, group, products, app, srcphase, resphase, signing = (ident(n) for n in range(1, 10))

def configs(listid, first, settings, base=None):
    for offset, name in enumerate(['Debug', 'Release']):
        s = dict(settings)
        if 'SDKROOT' in s:
            s['SWIFT_OPTIMIZATION_LEVEL'] = '"-Onone"' if name == 'Debug' else '"-O"'
            if name == 'Debug': s['ONLY_ACTIVE_ARCH'] = 'YES'
        body = ' '.join(f'{k} = {v};' for k, v in s.items())
        ref = f'baseConfigurationReference = {base}; ' if base else ''
        objs.append(f'{ident(first + offset)} = {{isa = XCBuildConfiguration; {ref}name = {name}; buildSettings = {{ {body} }}; }};')
    objs.append(f'{listid} = {{isa = XCConfigurationList; buildConfigurations = {seq([ident(first), ident(first + 1)])}; defaultConfigurationName = Release; }};')

objs += [
    f'{signing} = {{isa = PBXFileReference; lastKnownFileType = text.xcconfig; path = Signing.xcconfig; sourceTree = "<group>"; }};',
    f'{app} = {{isa = PBXFileReference; explicitFileType = wrapper.application; path = PlayroomSiege.app; sourceTree = BUILT_PRODUCTS_DIR; }};',
    f'{main} = {{isa = PBXGroup; children = {seq([group, signing, products])}; sourceTree = "<group>"; }};',
    f'{group} = {{isa = PBXGroup; children = {seq(children)}; path = PlayroomSiege; sourceTree = "<group>"; }};',
    f'{products} = {{isa = PBXGroup; children = {seq([app])}; name = Products; sourceTree = "<group>"; }};',
    f'{srcphase} = {{isa = PBXSourcesBuildPhase; files = {seq(phases["src"])}; }};',
    f'{resphase} = {{isa = PBXResourcesBuildPhase; files = {seq(phases["res"])}; }};',
    f'{target} = {{isa = PBXNativeTarget; name = PlayroomSiege; productName = PlayroomSiege; productReference = {app}; productType = "com.apple.product-type.application"; buildPhases = {seq([srcphase, resphase])}; buildRules = (); dependencies = (); buildConfigurationList = {ident(20)}; }};',
    f'{project} = {{isa = PBXProject; attributes = {{LastUpgradeCheck = 1600;}}; buildConfigurationList = {ident(10)}; compatibilityVersion = "Xcode 14.0"; developmentRegion = sv; knownRegions = (sv, Base, ); mainGroup = {main}; productRefGroup = {products}; targets = {seq([target])}; }};',
]
configs(ident(10), 11, {'SDKROOT': 'appletvos', 'TVOS_DEPLOYMENT_TARGET': '17.0', 'SWIFT_VERSION': '5.0', 'CLANG_ENABLE_MODULES': 'YES'})
configs(ident(20), 21, {
    'PRODUCT_NAME': '"$(TARGET_NAME)"', 'PRODUCT_BUNDLE_IDENTIFIER': 'info.isaksson.erland.PlayroomSiege',
    'INFOPLIST_FILE': 'Info.plist', 'TARGETED_DEVICE_FAMILY': '3', 'CODE_SIGN_STYLE': 'Automatic',
    'LD_RUNPATH_SEARCH_PATHS': '"$(inherited) @executable_path/Frameworks"'}, base=signing)

body = ''.join(f'\t\t{o}\n' for o in objs)
open('tvos/PlayroomSiege.xcodeproj/project.pbxproj', 'w').write(
    '// !$*UTF8*$!\n{\n\tarchiveVersion = 1;\n\tclasses = {};\n\tobjectVersion = 56;\n'
    f'\tobjects = {{\n{body}\t}};\n\trootObject = {project};\n}}\n')
