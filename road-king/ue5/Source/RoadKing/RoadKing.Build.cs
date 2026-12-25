using UnrealBuildTool;

public class RoadKing : ModuleRules
{
    public RoadKing(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new string[] {
            "Core", "CoreUObject", "Engine", "InputCore", "EnhancedInput", "UMG", "Slate", "SlateCore", "AIModule", "NavigationSystem"
        });
        PrivateDependencyModuleNames.AddRange(new string[] { "ChaosVehicles" });
    }
}
