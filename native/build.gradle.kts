plugins {
    kotlin("jvm") version "2.0.20"
}

kotlin {
    jvmToolchain(17)
}

sourceSets {
    main {
        kotlin.setSrcDirs(listOf("src"))
        kotlin.include(
            "SkyMixer.kt",
            "Pcm16Gain.kt",
            "PcmRingBuffer.kt",
            "PresetCatalog.kt",
            "PcmWavDecoder.kt",
        )
    }
    test {
        kotlin.setSrcDirs(listOf("tests"))
    }
}

tasks.register<JavaExec>("testPcm") {
    group = "verification"
    description = "Runs the synthetic PCM, DSP, preset, decoder and bounded-buffer tests."
    dependsOn(tasks.testClasses)
    classpath = sourceSets["test"].runtimeClasspath
    mainClass.set("sky.micgain.TestKt")
}
