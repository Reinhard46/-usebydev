import { ink } from "./model";
import type { Site } from "./model";

function literal(value: string) {
  return JSON.stringify(value.replace(/[\u0000-\u001f\u007f]/g," "));
}
function kotlin(value: string) {
  return literal(value).replaceAll("$","\\$");
}

export function ios(site: Site, link: string) {
  const rgb = [1,3,5].map(index=>(parseInt(site.accent.slice(index,index+2),16)/255).toFixed(4));
  return {
    "StudioApp.swift": `import SwiftUI

@main
struct StudioApp: App {
    var body: some Scene {
        WindowGroup { BusinessView() }
    }
}

struct BusinessView: View {
    let services = [${site.services.map(literal).join(", ")}]
    let accent = Color(red: ${rgb[0]}, green: ${rgb[1]}, blue: ${rgb[2]})
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Capsule().fill(accent).frame(width: 60, height: 6)
                Text(${literal(site.name)}).font(.headline)
                Text(${literal(site.area)}).foregroundColor(.secondary)
                ${site.phone ? `Text(${literal(site.phone)}).font(.subheadline)` : ""}
                Text(${literal(site.heading)}).font(.largeTitle.bold())
                Text(${literal(site.summary)}).font(.body)
                Divider()
                Text("Our services").font(.title2.bold())
                ForEach(services.indices, id: \\.self) { i in
                    Text(services[i]).padding().frame(maxWidth: .infinity, alignment: .leading)
                        .background(accent.opacity(0.1)).cornerRadius(12)
                }
                if let address = URL(string: ${literal(link)}) {
                    Link(${literal(site.action)}, destination: address).buttonStyle(.borderedProminent)
                }
            }.padding(24).frame(maxWidth: 640)
        }
    }
}
`,
    "Studio.xcodeproj/project.pbxproj": `// !$*UTF8*$!
{
  archiveVersion = 1;
  classes = {};
  objectVersion = 56;
  objects = {
    A00000000000000000000001 = {isa = PBXProject; buildConfigurationList = A00000000000000000000002; compatibilityVersion = "Xcode 14.0"; developmentRegion = en; knownRegions = (en,Base); mainGroup = A00000000000000000000003; productRefGroup = A00000000000000000000004; projectDirPath = ""; targets = (A00000000000000000000005); };
    A00000000000000000000002 = {isa = XCConfigurationList; buildConfigurations = (A00000000000000000000006,A00000000000000000000007); defaultConfigurationName = Release; };
    A00000000000000000000003 = {isa = PBXGroup; children = (A00000000000000000000008,A00000000000000000000004); sourceTree = "<group>"; };
    A00000000000000000000004 = {isa = PBXGroup; children = (A00000000000000000000009); name = Products; sourceTree = "<group>"; };
    A00000000000000000000005 = {isa = PBXNativeTarget; buildConfigurationList = A0000000000000000000000A; buildPhases = (A0000000000000000000000B); buildRules = (); dependencies = (); name = Studio; productName = Studio; productReference = A00000000000000000000009; productType = "com.apple.product-type.application"; };
    A00000000000000000000006 = {isa = XCBuildConfiguration; buildSettings = { SDKROOT = iphoneos; }; name = Debug; };
    A00000000000000000000007 = {isa = XCBuildConfiguration; buildSettings = { SDKROOT = iphoneos; }; name = Release; };
    A00000000000000000000008 = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = StudioApp.swift; sourceTree = "<group>"; };
    A00000000000000000000009 = {isa = PBXFileReference; explicitFileType = wrapper.application; path = Studio.app; sourceTree = BUILT_PRODUCTS_DIR; };
    A0000000000000000000000A = {isa = XCConfigurationList; buildConfigurations = (A0000000000000000000000C,A0000000000000000000000D); defaultConfigurationName = Release; };
    A0000000000000000000000B = {isa = PBXSourcesBuildPhase; buildActionMask = 2147483647; files = (A0000000000000000000000E); runOnlyForDeploymentPostprocessing = 0; };
    ${["Debug","Release"].map((mode,i)=>`A0000000000000000000000${i?"D":"C"} = {isa = XCBuildConfiguration; buildSettings = { PRODUCT_BUNDLE_IDENTIFIER = dev.usebydev.site${link.split("/").pop()?.replace(/[^a-zA-Z0-9]/g,"")}; PRODUCT_NAME = Studio; GENERATE_INFOPLIST_FILE = YES; INFOPLIST_KEY_UILaunchScreen_Generation = YES; INFOPLIST_KEY_UIApplicationSceneManifest_Generation = YES; IPHONEOS_DEPLOYMENT_TARGET = 16.0; SWIFT_VERSION = 5.0; TARGETED_DEVICE_FAMILY = "1,2"; }; name = ${mode}; };`).join("\n")}
    A0000000000000000000000E = {isa = PBXBuildFile; fileRef = A00000000000000000000008; };
  };
  rootObject = A00000000000000000000001;
}`,
    "README.txt":"Open Studio.xcodeproj in Xcode. Choose an iPhone simulator and Run. Set your own bundle identifier, team and app icons before distribution."
  };
}
export function android(site: Site, link: string) {
  const pkg="dev.usebydev.site"+link.split("/").pop()?.replace(/[^a-zA-Z0-9]/g,"");
  return {
    "settings.gradle.kts": `pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositories { google(); mavenCentral() } }
rootProject.name = "Studio"
include(":app")
`,
    "app/build.gradle.kts": `plugins {
    id("com.android.application") version "8.9.1"
    id("org.jetbrains.kotlin.android") version "2.1.20"
}
android {
    namespace = "${pkg}"
    compileSdk = 35
    defaultConfig {
        applicationId = "${pkg}"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
    }
}
`,
    "app/src/main/AndroidManifest.xml": `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:label="Studio" android:theme="@android:style/Theme.Material.Light.NoActionBar">
    <activity android:name=".MainActivity" android:exported="true">
      <intent-filter>
        <action android:name="android.intent.action.MAIN" />
        <category android:name="android.intent.category.LAUNCHER" />
      </intent-filter>
    </activity>
  </application>
</manifest>`,
    "app/src/main/java/MainActivity.kt": `package ${pkg}

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.widget.*

class MainActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val page = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val space = (24 * resources.displayMetrics.density).toInt()
        page.setPadding(space, space, space, space)
        page.setOnApplyWindowInsetsListener { view, insets ->
            view.setPadding(space, space + insets.systemWindowInsetTop, space, space + insets.systemWindowInsetBottom)
            insets
        }
        fun label(value: String, size: Float) {
            page.addView(TextView(this).apply {
                text = value
                textSize = size
                setTextColor(Color.rgb(24,36,35))
                setPadding(0, space / 2, 0, space / 2)
            })
        }
        label(${kotlin(site.name)}, 21f)
        label(${kotlin(site.area)}, 15f)
        ${site.phone ? `label(${kotlin(site.phone)}, 15f)` : ""}
        label(${kotlin(site.heading)}, 34f)
        label(${kotlin(site.summary)}, 17f)
        label("Our services", 23f)
        listOf(${site.services.map(kotlin).join(", ")}).forEach { label(it, 18f) }
        page.addView(Button(this).apply {
            text = ${kotlin(site.action)}
            setBackgroundColor(Color.parseColor(${kotlin(site.accent)}))
            setTextColor(Color.parseColor(${kotlin(ink(site.accent))}))
            setOnClickListener {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(${kotlin(link)}))
                try { startActivity(intent) } catch (_: android.content.ActivityNotFoundException) {
                    Toast.makeText(context, "No browser available", Toast.LENGTH_SHORT).show()
                }
            }
        })
        setContentView(ScrollView(this).apply { addView(page) })
    }
}
`,
    "README.txt":"Open the project folder in Android Studio with JDK 17, Gradle 8.11.1 and Android SDK 35. Run the app module on an emulator. Customize the identifier, launcher icon and signing before distribution."
  };
}
