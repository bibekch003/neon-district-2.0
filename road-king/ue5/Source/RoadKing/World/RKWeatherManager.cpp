#include "RKWeatherManager.h"
#include "Engine/DirectionalLight.h"
#include "Engine/ExponentialHeightFog.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"

ARKWeatherManager::ARKWeatherManager()
{
    PrimaryActorTick.bCanEverTick = true;
}

void ARKWeatherManager::SetWeather(ERKWeather NewWeather)
{
    Weather = NewWeather;
}

bool ARKWeatherManager::IsNight() const
{
    return Hour < 6.f || Hour > 19.5f;
}

float ARKWeatherManager::GetSurfaceGrip() const
{
    if (Weather == ERKWeather::Snow) return 0.42f;
    if (Wetness > 0.35f) return 0.68f;
    return 0.85f;
}

void ARKWeatherManager::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    Hour = FMath::Fmod(Hour + DeltaSeconds * MinutesPerRealSecond / 60.f, 24.f);

    const float SunAngle = ((Hour - 6.f) / 12.f) * PI;
    const float Elev = FMath::Sin(SunAngle);
    if (Sun)
    {
        Sun->SetActorRotation(FRotator(Elev * 60.f, 0.f, 0.f));
        if (UDirectionalLightComponent* L = Cast<UDirectionalLightComponent>(Sun->GetLightComponent()))
        {
            L->SetIntensity(FMath::Clamp(Elev * 8.f, 0.05f, 8.f));
        }
    }

    float TargetWet = 0.f;
    float FogDensity = 0.02f;
    switch (Weather)
    {
        case ERKWeather::Rain: TargetWet = 0.8f; FogDensity = 0.04f; break;
        case ERKWeather::HeavyRain: TargetWet = 1.f; FogDensity = 0.06f; break;
        case ERKWeather::Fog: TargetWet = 0.3f; FogDensity = 0.12f; break;
        case ERKWeather::Snow: TargetWet = 0.5f; FogDensity = 0.05f; break;
        case ERKWeather::Thunderstorm: TargetWet = 1.f; FogDensity = 0.07f; break;
        default: break;
    }
    Wetness = FMath::FInterpTo(Wetness, TargetWet, DeltaSeconds, 0.25f);
    if (Fog)
    {
        if (UExponentialHeightFogComponent* F = Fog->GetComponent())
        {
            F->SetFogDensity(FogDensity);
        }
    }
}
