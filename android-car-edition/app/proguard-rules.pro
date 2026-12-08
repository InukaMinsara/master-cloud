# Keep Media3 & Room entities and Kotlin metadata clean
-keep class com.mastercloud.car.core.data.** { *; }
-keepclassmembers class * extends androidx.room.RoomDatabase { <init>(); }
-dontwarn okhttp3.**
-dontwarn okio.**
