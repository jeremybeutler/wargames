package org.wargames.repository;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.wargames.model.SaturnineOrder;

public interface SaturnineOrderRepository extends JpaRepository<SaturnineOrder, Long> {
    List<SaturnineOrder> findByGameCodeAndOrderNumberGreaterThanOrderByOrderNumberAsc(String gameCode, int number);

    /** Clears the last battle's orders before the next one starts. */
    @Modifying
    @Query("delete from SaturnineOrder o where o.gameCode = :code")
    int clear(@Param("code") String code);
}
