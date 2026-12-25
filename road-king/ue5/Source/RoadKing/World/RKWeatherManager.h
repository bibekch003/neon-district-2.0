#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "RKWeatherManager.generated.h"

class ADirectionalLight;
class ASkyAtmosphere;
class AExponentialHeightFog;
class UNiagaraComponent;

UENUM(BlueprintType)
enum class ERKWeather : uint8 { Clear, Cloudy, Overcast, Rain, HeavyRain, Fog, Thunderstorm, Snow };

UCLASS()
class ROADKING_API ARKWeatherManager : public AActor
{
    GENERATED_BODY()
public:
    ARKWeatherManager();
    virtual void Tick(float DeltaSeconds) override;

    UPROPERTY(EditAnywhere, BlueprintReadWrite) ERKWeather Weather = ERKWeather::Clear;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float Hour = 10.f;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) float MinutesPerRealSecond = 1.f;
    UPROPERTY(BlueprintReadOnly) float Wetness = 0.f;

    UPROPERTY(VisibleAnywhere) TObjectPtr<ADirectionalLight> Sun;
    UPROPERTY(VisibleAnywhere) TObjectPtr<AExponentialHeightFog> Fog;

    UFUNCTION(BlueprintCallable) void SetWeather(ERKWeather NewWeather);
    UFUNCTION(BlueprintCallable) void SetHour(float NewHour) { Hour = FMath::Fmod(NewHour + 24.f, 24.f); }
    UFUNCTION(BlueprintCallable) float GetSurfaceGrip() const;
    UFUNCTION(BlueprintCallable) bool IsNight() const;
};
