#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "RKTruckTypes.h"
#include "RKTruckPawn.generated.h"

class UStaticMeshComponent;
class USpotLightComponent;
class USpringArmComponent;
class UCameraComponent;

/**
 * Heavy-truck pawn. Physics are simulated in C++ (torque curve, 12-speed gearbox,
 * air brakes, retarder, trailer articulation) and applied to the actor transform.
 * A Chaos Vehicles setup can be layered on top by swapping the movement code in Tick.
 */
UCLASS()
class ROADKING_API ARKTruckPawn : public APawn
{
    GENERATED_BODY()

public:
    ARKTruckPawn();

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Truck") FRKTruckSpec Spec;
    UPROPERTY(BlueprintReadOnly, Category = "Truck") FRKTruckCondition Condition;
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Truck") ERKTransmission Transmission = ERKTransmission::Automatic;
    UPROPERTY(BlueprintReadOnly, Category = "Truck") float SpeedMs = 0.f;
    UPROPERTY(BlueprintReadOnly, Category = "Truck") float EngineRpm = 600.f;
    UPROPERTY(BlueprintReadOnly, Category = "Truck") int32 Gear = 1;
    UPROPERTY(BlueprintReadOnly, Category = "Truck") float SteerRad = 0.f;
    UPROPERTY(BlueprintReadOnly, Category = "Truck") float AirPressureBar = 8.5f;
    UPROPERTY(BlueprintReadOnly, Category = "Truck") float FuelL = 900.f;
    UPROPERTY(BlueprintReadOnly, Category = "Truck") float TrailerAngleRad = 0.f;
    UPROPERTY(BlueprintReadOnly, Category = "Truck") float CargoDamagePct = 0.f;
    UPROPERTY(BlueprintReadOnly, Category = "Truck") float TrailerMassKg = 0.f;
    UPROPERTY(BlueprintReadOnly, Category = "Truck") bool bEngineOn = true;
    UPROPERTY(BlueprintReadOnly, Category = "Truck") float OdometerM = 0.f;

    UPROPERTY(BlueprintReadWrite, Category = "Input") FRKTruckInput Input;

    UFUNCTION(BlueprintCallable) void SetSpec(const FRKTruckSpec& NewSpec);
    UFUNCTION(BlueprintCallable) void AttachTrailer(float MassKg, float LengthM, float Fragility);
    UFUNCTION(BlueprintCallable) void DetachTrailer();
    UFUNCTION(BlueprintCallable) void ApplyDamage(FName Part, float Amount);
    UFUNCTION(BlueprintCallable) void RepairAll();
    UFUNCTION(BlueprintCallable) float GetSpeedKmh() const { return FMath::Abs(SpeedMs) * 3.6f; }

    virtual void Tick(float DeltaSeconds) override;
    virtual void BeginPlay() override;

    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> ChassisMesh;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> CabMesh;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> TrailerMesh;
    UPROPERTY(VisibleAnywhere) TObjectPtr<USpotLightComponent> HeadlightL;
    UPROPERTY(VisibleAnywhere) TObjectPtr<USpotLightComponent> HeadlightR;
    UPROPERTY(VisibleAnywhere) TObjectPtr<USpringArmComponent> ChaseArm;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UCameraComponent> ChaseCamera;
    UPROPERTY(VisibleAnywhere) TObjectPtr<UCameraComponent> CockpitCamera;

private:
    float GearRatio() const;
    float TorqueAt(float Rpm) const;
    void StepPhysics(float Dt);
    float TrailerLengthM = 12.2f;
    float TrailerFragility = 0.3f;
    bool bHasTrailer = false;
    float ShiftTimer = 0.f;
    float Bob = 0.f, BobVel = 0.f, Pitch = 0.f, Roll = 0.f;
    float LastG = 0.f;
};
